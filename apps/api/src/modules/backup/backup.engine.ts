import crypto from "crypto";
import { once } from "events";
import fs from "fs";
import { finished } from "stream/promises";
import { promisify } from "util";
import zlib from "zlib";
import { Prisma } from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { orderSelfRef } from "./backup.calc";
import { buildModels, ModelInfo } from "./backup.model";

const gunzip = promisify(zlib.gunzip);
const PAGE = 2000;
const INSERT_BATCH = 500;
const MAX_UNPACKED = 800 * 1024 * 1024;
const MAGIC = Buffer.from("SBKE1\n"); // marks an encrypted file
export const FORMAT = 1;

export interface Header {
  type: "header";
  format: number;
  app: string;
  createdAt: string;
  schemaVersion: string;
}
export interface End {
  type: "end";
  counts: Record<string, number>;
  rows: number;
  sha256: string;
}
export const encryptionKey = (): Buffer | null =>
  env.BACKUP_ENCRYPTION_KEY
    ? Buffer.from(env.BACKUP_ENCRYPTION_KEY, "hex")
    : null;

/** The name of the last database migration. A backup can only be restored into the same version. */
export async function schemaVersion() {
  const rows = await prisma.$queryRaw<
    { migration_name: string }[]
  >`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY finished_at DESC LIMIT 1`;
  return rows[0]?.migration_name ?? "unknown";
}

type Delegate = {
  findMany: (a: unknown) => Promise<Record<string, unknown>[]>;
  createMany: (a: unknown) => Promise<unknown>;
};
const delegateOf = (tx: Prisma.TransactionClient, m: ModelInfo) =>
  (tx as unknown as Record<string, Delegate>)[m.delegate];

async function* readTable(
  tx: Prisma.TransactionClient,
  m: ModelInfo,
): AsyncGenerator<Record<string, unknown>[]> {
  const d = delegateOf(tx, m);
  const orderBy = m.idFields.map((f) => ({ [f]: "asc" }));
  if (m.selfFks.length) {
    const idf = m.idFields[0];
    const rows = orderSelfRef(
      await d.findMany({ orderBy }),
      (r) => String(r[idf]),
      (r) =>
        m.selfFks
          .map((f) => r[f])
          .filter((v): v is string => typeof v === "string"),
    );
    for (let i = 0; i < rows.length; i += PAGE) yield rows.slice(i, i + PAGE);
    return;
  }
  if (m.idFields.length === 1) {
    const f = m.idFields[0];
    let cursor: unknown;
    for (;;) {
      const rows = await d.findMany({
        take: PAGE,
        orderBy,
        ...(cursor !== undefined && { cursor: { [f]: cursor }, skip: 1 }),
      });
      if (rows.length) yield rows;
      if (rows.length < PAGE) return;
      cursor = rows[rows.length - 1][f];
    }
  }
  for (let skip = 0; ; skip += PAGE) {
    const rows = await d.findMany({ take: PAGE, skip, orderBy });
    if (rows.length) yield rows;
    if (rows.length < PAGE) return;
  }
}

// ---------------- Writing ----------------
export async function writeBackupFile(finalPath: string) {
  const tmp = `${finalPath}.tmp`;
  const version = await schemaVersion();
  const models = buildModels();
  const out = fs.createWriteStream(tmp);
  const gzip = zlib.createGzip();
  gzip.pipe(out);
  const hash = crypto.createHash("sha256");
  const counts: Record<string, number> = {};
  let rows = 0;
  const write = async (s: string) => {
    if (!gzip.write(s)) await once(gzip, "drain");
  };

  try {
    const header: Header = {
      type: "header",
      format: FORMAT,
      app: "school-erp",
      createdAt: new Date().toISOString(),
      schemaVersion: version,
    };
    await write(`${JSON.stringify(header)}\n`);
    // One snapshot of the whole database, so no table is read at a different moment from another.
    await prisma.$transaction(
      async (tx) => {
        for (const m of models) {
          counts[m.name] = 0;
          for await (const page of readTable(tx, m)) {
            for (const row of page) {
              const line = `${JSON.stringify({ t: m.name, d: row })}\n`;
              hash.update(line);
              await write(line);
              counts[m.name]++;
              rows++;
            }
          }
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: 15 * 60_000,
        maxWait: 30_000,
      },
    );
    const sha256 = hash.digest("hex");
    const end: End = { type: "end", counts, rows, sha256 };
    await write(`${JSON.stringify(end)}\n`);
    gzip.end();
    await finished(out);

    const key = encryptionKey();
    if (key) {
      const plain = await fs.promises.readFile(tmp);
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      await fs.promises.writeFile(
        finalPath,
        Buffer.concat([
          MAGIC,
          iv,
          cipher.update(plain),
          cipher.final(),
          cipher.getAuthTag(),
        ]),
        { mode: 0o600 },
      );
      await fs.promises.rm(tmp);
    } else {
      await fs.promises.rename(tmp, finalPath);
    }
    return {
      tables: models.length,
      rows,
      sha256,
      schemaVersion: version,
      encrypted: !!key,
    };
  } catch (e) {
    gzip.destroy();
    out.destroy();
    await fs.promises.rm(tmp, { force: true });
    await fs.promises.rm(finalPath, { force: true });
    throw e;
  }
}

// ---------------- Reading ----------------
function decode(raw: Buffer): Buffer {
  if (raw.subarray(0, MAGIC.length).equals(MAGIC)) {
    const key = encryptionKey();
    if (!key)
      throw new Error(
        "This backup is encrypted. Set BACKUP_ENCRYPTION_KEY on the server to the key it was made with.",
      );
    const iv = raw.subarray(MAGIC.length, MAGIC.length + 12);
    const tag = raw.subarray(raw.length - 16);
    const data = raw.subarray(MAGIC.length + 12, raw.length - 16);
    try {
      const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(data), d.final()]);
    } catch {
      throw new Error(
        "This backup could not be decrypted. The key is wrong or the file is damaged.",
      );
    }
  }
  if (raw[0] === 0x1f && raw[1] === 0x8b) return raw;
  throw new Error("This is not a school backup file");
}

async function* readLines(file: string): AsyncGenerator<string> {
  const buf = await gunzip(decode(await fs.promises.readFile(file)), {
    maxOutputLength: MAX_UNPACKED,
  }).catch((e: Error) => {
    throw new Error(
      /maxOutputLength|larger/i.test(e.message)
        ? "This backup is too large to restore from the app"
        : `The backup file is damaged (${e.message})`,
    );
  });
  let pos = 0;
  while (pos < buf.length) {
    let nl = buf.indexOf(10, pos);
    if (nl === -1) nl = buf.length;
    if (nl > pos) yield buf.toString("utf8", pos, nl);
    pos = nl + 1;
  }
}

/** Reads the whole file and checks its format, its row counts and its checksum. */
export async function verifyFile(
  file: string,
): Promise<
  { ok: true; header: Header; end: End } | { ok: false; error: string }
> {
  try {
    const hash = crypto.createHash("sha256");
    const counts: Record<string, number> = {};
    let header: Header | null = null;
    let end: End | null = null;
    let first = true;
    for await (const line of readLines(file)) {
      if (first) {
        first = false;
        if (!line.startsWith('{"type":"header"'))
          return { ok: false, error: "This is not a school backup file" };
        header = JSON.parse(line) as Header;
        if (header.format !== FORMAT)
          return {
            ok: false,
            error:
              "This backup was made by an incompatible version of the system",
          };
      } else if (line.startsWith('{"type":"end"'))
        end = JSON.parse(line) as End;
      else {
        const name = /^\{"t":"([A-Za-z0-9_]+)"/.exec(line)?.[1];
        if (!name)
          return {
            ok: false,
            error: "The backup contains a line that cannot be read",
          };
        hash.update(`${line}\n`);
        counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    if (!header || !end)
      return {
        ok: false,
        error: "The backup is incomplete. It may have been cut short.",
      };
    if (hash.digest("hex") !== end.sha256)
      return {
        ok: false,
        error: "The backup was changed or damaged: its checksum does not match",
      };
    for (const [k, n] of Object.entries(end.counts))
      if ((counts[k] ?? 0) !== n)
        return { ok: false, error: `The backup is missing rows of ${k}` };
    return { ok: true, header, end };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "The file could not be read",
    };
  }
}

// ---------------- Restoring ----------------
const prepare = (m: ModelInfo, row: Record<string, unknown>) => {
  for (const f of m.jsonFields)
    if (row[f.name] === null)
      row[f.name] = f.required ? Prisma.JsonNull : Prisma.DbNull;
  return row;
};

/** Empties every table and puts the backup's rows in, all in one transaction: if anything fails, nothing changes. */
export async function restoreFile(file: string) {
  const models = buildModels();
  const byName = new Map(models.map((m) => [m.name, m]));
  const inserted: Record<string, number> = {};
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe(
        `TRUNCATE TABLE ${models.map((m) => `"${m.table}"`).join(", ")} RESTART IDENTITY CASCADE`,
      );
      let current: ModelInfo | null = null;
      let batch: Record<string, unknown>[] = [];
      let end: End | null = null;
      const flush = async () => {
        if (current && batch.length) {
          await delegateOf(tx, current).createMany({ data: batch });
          inserted[current.name] += batch.length;
        }
        batch = [];
      };
      for await (const line of readLines(file)) {
        if (line.startsWith('{"type":"header"')) continue;
        if (line.startsWith('{"type":"end"')) {
          end = JSON.parse(line) as End;
          continue;
        }
        const { t, d } = JSON.parse(line) as {
          t: string;
          d: Record<string, unknown>;
        };
        const m = byName.get(t);
        if (!m)
          throw new Error(
            `The backup has a table this version does not know: ${t}`,
          );
        if (m !== current) {
          await flush();
          current = m;
          inserted[m.name] ??= 0;
        }
        batch.push(prepare(m, d));
        if (batch.length >= INSERT_BATCH) await flush();
      }
      await flush();
      if (!end) throw new Error("The backup is incomplete");
      for (const m of models)
        if ((inserted[m.name] ?? 0) !== ((end as End).counts[m.name] ?? 0))
          throw new Error(`Row count mismatch in ${m.name}`);
    },
    { timeout: 30 * 60_000, maxWait: 60_000 },
  );
  return inserted;
}
