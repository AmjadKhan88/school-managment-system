import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { ACTION_LABEL, MODULE_GROUPS, MODULE_LABEL } from "./shared";

interface RoleRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  isAdmin: boolean;
  users: number;
  permissions: number;
}
interface RoleDetail extends RoleRow {
  grants: string[];
}
interface Catalog {
  modules: string[];
  actions: string[];
}

export default function RolesPage() {
  const can = useAuth((s) => s.can);
  const [selected, setSelected] = useState("");
  const [creating, setCreating] = useState(false);
  const roles = useQuery({
    queryKey: ["admin", "roles"],
    queryFn: async () =>
      (await api.get<{ data: RoleRow[] }>("/roles")).data.data,
  });
  const current =
    selected ||
    roles.data?.find((r) => r.slug === "teacher")?.id ||
    roles.data?.[0]?.id ||
    "";

  return (
    <>
      <PageHeader
        title="Roles and Permissions"
        subtitle="Decide what each kind of user may see and do. Changes reach the server at once."
        actions={
          can("roles", "CREATE") && (
            <button className="btn-primary" onClick={() => setCreating(true)}>
              <Plus size={16} />
              New role
            </button>
          )
        }
      />
      {roles.isLoading && (
        <Loader2 className="mx-auto mt-8 animate-spin text-slate-400" />
      )}
      {roles.isError && (
        <div className="card p-6 text-center text-sm text-rose-600">
          {apiMessage(roles.error, "Could not load")}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <ul className="card max-h-[75vh] divide-y divide-line self-start overflow-y-auto">
          {roles.data?.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => setSelected(r.id)}
                className={cn(
                  "w-full px-4 py-3 text-left",
                  current === r.id ? "bg-brand-50" : "hover:bg-slate-50",
                )}
              >
                <p className="flex items-center gap-1.5 text-sm font-bold text-ink-950">
                  {r.name}
                  {r.isAdmin && <Lock size={12} className="text-slate-400" />}
                </p>
                <p className="text-xs text-slate-500">
                  {r.isAdmin ? "Full access" : `${r.permissions} permissions`} ·{" "}
                  {r.users} user{r.users === 1 ? "" : "s"}
                  {!r.isSystem && " · custom"}
                </p>
              </button>
            </li>
          ))}
        </ul>
        {current && (
          <Editor
            key={current}
            roleId={current}
            onDeleted={() => setSelected("")}
          />
        )}
      </div>
      {creating && (
        <NewRole
          roles={roles.data ?? []}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setSelected(id);
          }}
        />
      )}
    </>
  );
}

function Editor({
  roleId,
  onDeleted,
}: {
  roleId: string;
  onDeleted: () => void;
}) {
  const role = useQuery({
    queryKey: ["admin", "role", roleId],
    queryFn: async () =>
      (await api.get<{ data: RoleDetail }>(`/roles/${roleId}`)).data.data,
  });
  const cat = useQuery({
    queryKey: ["admin", "catalog"],
    queryFn: async () =>
      (await api.get<{ data: Catalog }>("/roles/catalog")).data.data,
  });
  if (role.isLoading || cat.isLoading)
    return <Loader2 className="mx-auto mt-8 animate-spin text-slate-400" />;
  if (!role.data || !cat.data)
    return (
      <div className="card p-6 text-center text-sm text-rose-600">
        {apiMessage(role.error ?? cat.error, "Could not load")}
      </div>
    );
  return <Matrix role={role.data} catalog={cat.data} onDeleted={onDeleted} />;
}

function Matrix({
  role,
  catalog,
  onDeleted,
}: {
  role: RoleDetail;
  catalog: Catalog;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const locked = role.isAdmin || !can("roles", "EDIT");
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [grants, setGrants] = useState(new Set(role.grants));
  const key = (m: string, a: string) => `${m}:${a}`;
  const dirty =
    name !== role.name ||
    description !== (role.description ?? "") ||
    grants.size !== role.grants.length ||
    role.grants.some((g) => !grants.has(g));

  // The actor may only switch on what they hold themselves. Switching off is always allowed.
  const disabled = (m: string, a: string) =>
    locked || (!grants.has(key(m, a)) && !can(m as never, a as never));
  const set = (m: string, a: string, on: boolean) =>
    setGrants((prev) => {
      const n = new Set(prev);
      if (on) {
        n.add(key(m, a));
        if (a !== "VIEW" && can(m as never, "VIEW" as never))
          n.add(key(m, "VIEW"));
        else if (a !== "VIEW" && !n.has(key(m, "VIEW"))) n.delete(key(m, a));
      } else if (a === "VIEW")
        catalog.actions.forEach((x) => n.delete(key(m, x)));
      else n.delete(key(m, a));
      return n;
    });
  const rowAll = (m: string) => {
    const on = !catalog.actions.every((a) => grants.has(key(m, a)));
    catalog.actions.forEach((a) => {
      if (!disabled(m, a) || !on) set(m, a, on);
    });
  };

  const save = useMutation({
    mutationFn: () =>
      api.put(`/roles/${role.id}`, { name, description, grants: [...grants] }),
    onSuccess: () => {
      toast.success("Role saved");
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const del = useMutation({
    mutationFn: () => api.delete(`/roles/${role.id}`),
    onSuccess: () => {
      toast.success("Role deleted");
      qc.invalidateQueries({ queryKey: ["admin"] });
      onDeleted();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });

  const known = new Set(MODULE_GROUPS.flatMap(([, m]) => m));
  const groups: [string, string[]][] = [
    ...MODULE_GROUPS.map(
      ([t, m]) =>
        [t, m.filter((x) => catalog.modules.includes(x))] as [string, string[]],
    ),
    ["Other", catalog.modules.filter((m) => !known.has(m))],
  ];

  return (
    <div className="card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <Field label="Role name">
            <input
              disabled={locked || role.isSystem}
              className="input mt-1.5 font-normal disabled:bg-slate-50"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Description">
            <input
              disabled={locked || role.isSystem}
              className="input mt-1.5 font-normal disabled:bg-slate-50"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
        </div>
        <div className="flex gap-2">
          {!role.isSystem && can("roles", "DELETE") && (
            <button
              className="btn border border-rose-300 text-rose-600"
              disabled={del.isPending}
              onClick={() =>
                window.confirm(`Delete the role ${role.name}?`) && del.mutate()
              }
            >
              <Trash2 size={15} />
              Delete
            </button>
          )}
          {!locked && (
            <button
              className="btn-primary"
              disabled={!dirty || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )}
              Save
            </button>
          )}
        </div>
      </div>
      {role.isAdmin && (
        <p className="m-4 flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          <Lock size={15} />
          This role always has full access to everything, including anything
          added later. It cannot be changed.
        </p>
      )}
      {role.users > 0 && !role.isAdmin && (
        <p className="px-4 pt-3 text-xs text-slate-500">
          {role.users} user{role.users === 1 ? " has" : "s have"} this role. A
          change applies to them straight away on the server, and to their menu
          when they next sign in or reload.
        </p>
      )}

      <div className="overflow-x-auto p-4">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold text-slate-500">
              <th className="py-2 pr-3">Area</th>
              {catalog.actions.map((a) => (
                <th key={a} className="px-2 text-center">
                  {ACTION_LABEL[a] ?? a}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {groups
              .filter(([, m]) => m.length)
              .map(([title, modules]) => (
                <>
                  <tr key={title}>
                    <td
                      colSpan={catalog.actions.length + 2}
                      className="bg-slate-50 px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-500"
                    >
                      {title}
                    </td>
                  </tr>
                  {modules.map((m) => (
                    <tr key={m} className="border-b border-line">
                      <td className="py-2 pr-3 font-semibold">
                        {MODULE_LABEL[m] ?? m}
                      </td>
                      {catalog.actions.map((a) => (
                        <td key={a} className="px-2 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand-600"
                            aria-label={`${MODULE_LABEL[m] ?? m}: ${ACTION_LABEL[a] ?? a}`}
                            checked={grants.has(key(m, a))}
                            disabled={disabled(m, a)}
                            onChange={(e) => set(m, a, e.target.checked)}
                          />
                        </td>
                      ))}
                      <td className="text-right">
                        {!locked && (
                          <button
                            className="rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                            onClick={() => rowAll(m)}
                          >
                            All
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </>
              ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">
          Ticking anything also ticks View. Unticking View removes everything in
          that row. A box is greyed out when your own role does not allow it,
          because you can only give permissions you have.
        </p>
      </div>
    </div>
  );
}

function NewRole({
  roles,
  onClose,
  onCreated,
}: {
  roles: RoleRow[];
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [copyFrom, setCopyFrom] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const grants = copyFrom
        ? (await api.get<{ data: RoleDetail }>(`/roles/${copyFrom}`)).data.data
            .grants
        : [];
      return (
        await api.post<{ data: { id: string } }>("/roles", {
          name,
          description,
          grants,
        })
      ).data.data;
    },
    onSuccess: (r) => {
      toast.success("Role created. Now choose its permissions.");
      qc.invalidateQueries({ queryKey: ["admin"] });
      onCreated(r.id);
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title="New role"
      onClose={onClose}
      onSubmit={() => save.mutate()}
      busy={save.isPending}
      submitLabel="Create role"
    >
      <Field label="Role name *">
        <input
          required
          autoFocus
          className="input mt-1.5 font-normal"
          placeholder="Exam Controller"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Description">
        <input
          className="input mt-1.5 font-normal"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Field label="Start from">
        <select
          className="input mt-1.5 font-normal"
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
        >
          <option value="">An empty role</option>
          {roles
            .filter((r) => !r.isAdmin)
            .map((r) => (
              <option key={r.id} value={r.id}>
                Copy of {r.name}
              </option>
            ))}
        </select>
      </Field>
      <p className="text-xs text-slate-500">
        If you copy a role, you only receive the permissions you hold yourself.
      </p>
    </Modal>
  );
}
