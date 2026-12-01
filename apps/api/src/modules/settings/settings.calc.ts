export const MAX_LOGO_BYTES = 200 * 1024;

const png = (b: Buffer) =>
  b
    .subarray(0, 8)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const jpg = (b: Buffer) =>
  b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const webp = (b: Buffer) =>
  b.subarray(0, 4).toString("latin1") === "RIFF" &&
  b.subarray(8, 12).toString("latin1") === "WEBP";
const MAGIC: Record<string, (b: Buffer) => boolean> = { png, jpeg: jpg, webp };

/** Checks the declared type, the real first bytes and the size of a logo sent as a data URL. */
export function parseLogoDataUrl(
  url: string,
): { ok: true; bytes: number } | { ok: false; error: string } {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    url,
  );
  if (!m) return { ok: false, error: "Use a PNG, JPG or WebP image" };
  const buf = Buffer.from(m[2], "base64");
  if (!MAGIC[m[1]](buf))
    return {
      ok: false,
      error: `The file is not a real ${m[1].toUpperCase()} image`,
    };
  if (buf.length > MAX_LOGO_BYTES)
    return {
      ok: false,
      error: "The logo is too large. Use an image under 200 KB.",
    };
  return { ok: true, bytes: buf.length };
}
