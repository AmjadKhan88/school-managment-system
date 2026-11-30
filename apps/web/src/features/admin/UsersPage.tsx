import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, fmtDate, useDebounced } from "@/features/students/shared";
import { Modal } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";
import { KIND_LABEL } from "./shared";

interface RoleRef {
  id: string;
  name: string;
  slug: string;
}
interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  kind: "STAFF" | "STUDENT" | "PARENT" | "OTHER";
  employeeNo: string | null;
  roles: RoleRef[];
}
interface Paged {
  items: UserRow[];
  total: number;
  page: number;
  pageSize: number;
}
interface AssignableRole {
  id: string;
  name: string;
  slug: string;
  isSystem: boolean;
  permissions: number;
}
interface Creds {
  email: string;
  tempPassword: string;
}

const useAssignable = () =>
  useQuery({
    queryKey: ["admin", "assignable-roles"],
    queryFn: async () =>
      (await api.get<{ data: AssignableRole[] }>("/users/assignable-roles"))
        .data.data,
  });

export default function UsersPage() {
  const [tab, setTab] = useState<"users" | "logins">("users");
  return (
    <>
      <PageHeader
        title="User Management"
        subtitle="Everyone who can sign in, and what each person is allowed to do."
      />
      <div className="mb-4 flex gap-1 border-b border-line">
        {(
          [
            ["users", "Users"],
            ["logins", "Login history"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn(
              "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold",
              tab === k
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "users" ? <UsersTab /> : <LoginsTab />}
    </>
  );
}

function UsersTab() {
  const qc = useQueryClient();
  const can = useAuth((s) => s.can);
  const me = useAuth((s) => s.user?.id);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<UserRow | "new" | null>(null);
  const [creds, setCreds] = useState<Creds | null>(null);
  const dq = useDebounced(q);
  const roles = useAssignable();
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const params = {
    q: dq || undefined,
    kind: kind || undefined,
    roleId: roleId || undefined,
    status: status || undefined,
    page,
    pageSize: 25,
  };
  const list = useQuery({
    queryKey: ["admin", "users", params],
    queryFn: async () =>
      (await api.get<{ data: Paged }>("/users", { params })).data.data,
    placeholderData: keepPreviousData,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });

  const resetPw = useMutation({
    mutationFn: (id: string) =>
      api.post<{ data: Creds }>(`/users/${id}/reset-password`),
    onSuccess: (r) => {
      setCreds(r.data.data);
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const active = useMutation({
    mutationFn: (v: { id: string; isActive: boolean }) =>
      api.post(`/users/${v.id}/active`, { isActive: v.isActive }),
    onSuccess: (_r, v) => {
      toast.success(
        v.isActive ? "Account enabled" : "Account disabled and signed out",
      );
      refresh();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });

  return (
    <>
      <div className="mb-4 flex justify-end">
        {can("users", "CREATE") && (
          <button className="btn-primary" onClick={() => setDialog("new")}>
            <Plus size={16} />
            Add user
          </button>
        )}
      </div>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Name, email or phone"
            value={q}
            onChange={(e) => reset(setQ)(e.target.value)}
          />
        </div>
        <select
          className="input"
          value={kind}
          onChange={(e) => reset(setKind)(e.target.value)}
          aria-label="Kind"
        >
          <option value="">All kinds</option>
          {Object.entries(KIND_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v[0]}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={roleId}
          onChange={(e) => reset(setRoleId)(e.target.value)}
          aria-label="Role"
        >
          <option value="">All roles</option>
          {roles.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select
          className="input"
          value={status}
          onChange={(e) => reset(setStatus)(e.target.value)}
          aria-label="Status"
        >
          <option value="">Active and disabled</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Disabled</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["User", "Kind", "Roles", "Last sign-in", "Status"].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3">
                  {h}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {list.isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-slate-400"
                    size={18}
                  />
                </td>
              </tr>
            )}
            {list.isError && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-rose-600"
                >
                  {apiMessage(list.error, "Could not load")}
                </td>
              </tr>
            )}
            {d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No users match.
                </td>
              </tr>
            )}
            {d?.items.map((u) => {
              const portal = u.kind === "STUDENT" || u.kind === "PARENT";
              return (
                <tr
                  key={u.id}
                  className={cn(
                    "border-b border-line last:border-0",
                    !u.isActive && "text-slate-400",
                  )}
                >
                  <td className="px-4 py-3">
                    <span className="font-semibold">
                      {u.fullName}
                      {u.id === me && (
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          (you)
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {u.email}
                      {u.phone ? ` · ${u.phone}` : ""}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        KIND_LABEL[u.kind][1],
                      )}
                    >
                      {KIND_LABEL[u.kind][0]}
                    </span>
                    {u.employeeNo && (
                      <span className="block text-xs text-slate-500">
                        {u.employeeNo}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((r) => (
                        <span
                          key={r.id}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600"
                        >
                          {r.name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    {u.lastLoginAt ? fmtDate(u.lastLoginAt) : "Never"}
                    {u.mustChangePassword && (
                      <span className="block text-amber-700">
                        temporary password
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        u.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-600",
                      )}
                    >
                      {u.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">
                    <div className="inline-flex gap-1">
                      {can("users", "EDIT") && !portal && (
                        <button
                          className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                          onClick={() => setDialog(u)}
                          aria-label={`Edit ${u.fullName}`}
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                      {can("users", "EDIT") && u.id !== me && (
                        <button
                          className="rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          disabled={resetPw.isPending}
                          onClick={() =>
                            window.confirm(
                              `Reset the password for ${u.email}? They will be signed out and given a temporary password.`,
                            ) && resetPw.mutate(u.id)
                          }
                        >
                          <KeyRound size={13} className="mr-1 inline" />
                          Reset
                        </button>
                      )}
                      {can("users", "EDIT") && u.id !== me && (
                        <button
                          className={cn(
                            "rounded-md px-2 py-1 text-xs font-semibold",
                            u.isActive
                              ? "text-rose-600 hover:bg-rose-50"
                              : "text-emerald-700 hover:bg-emerald-50",
                          )}
                          disabled={active.isPending}
                          onClick={() =>
                            (u.isActive
                              ? window.confirm(
                                  `Disable ${u.fullName}? They will be signed out and cannot sign in.`,
                                )
                              : true) &&
                            active.mutate({ id: u.id, isActive: !u.isActive })
                          }
                        >
                          {u.isActive ? "Disable" : "Enable"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {d && d.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-slate-600">
            <span>
              Showing {(d.page - 1) * d.pageSize + 1}–
              {Math.min(d.page * d.pageSize, d.total)} of {d.total}
            </span>
            <div className="flex items-center gap-1">
              <button
                className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2">
                Page {page} of {pages}
              </span>
              <button
                className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Student and parent logins are created from the student profile, under
        Portal logins. Here you can reset or disable them.
      </p>

      {dialog && (
        <UserDialog
          user={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
          onCreated={(c) => {
            setDialog(null);
            setCreds(c);
            refresh();
          }}
          onSaved={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
      {creds && <CredsDialog creds={creds} onClose={() => setCreds(null)} />}
    </>
  );
}

function UserDialog({
  user,
  onClose,
  onCreated,
  onSaved,
}: {
  user: UserRow | null;
  onClose: () => void;
  onCreated: (c: Creds) => void;
  onSaved: () => void;
}) {
  const roles = useAssignable();
  const [f, setF] = useState({
    fullName: user?.fullName ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    roleIds: user?.roles.map((r) => r.id) ?? ([] as string[]),
  });
  const save = useMutation({
    mutationFn: async () =>
      user
        ? (
            await api.put(`/users/${user.id}`, {
              fullName: f.fullName,
              phone: f.phone,
              roleIds: f.roleIds,
            })
          ).data
        : (await api.post<{ data: Creds }>("/users", f)).data,
    onSuccess: (r) => {
      toast.success(user ? "User saved" : "User created");
      if (user) onSaved();
      else onCreated((r as { data: Creds }).data);
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const toggle = (id: string) =>
    setF((s) => ({
      ...s,
      roleIds: s.roleIds.includes(id)
        ? s.roleIds.filter((x) => x !== id)
        : [...s.roleIds, id],
    }));
  return (
    <Modal
      title={user ? "Edit user" : "Add user"}
      wide
      onClose={onClose}
      onSubmit={() =>
        f.roleIds.length
          ? save.mutate()
          : toast.error("Choose at least one role")
      }
      busy={save.isPending}
      submitLabel={user ? "Save" : "Create user"}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *">
          <input
            required
            className="input mt-1.5 font-normal"
            value={f.fullName}
            onChange={(e) => setF({ ...f, fullName: e.target.value })}
          />
        </Field>
        <Field label="Phone">
          <input
            className="input mt-1.5 font-normal"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
          />
        </Field>
        <Field label="Email (used to sign in) *" className="sm:col-span-2">
          <input
            required
            type="email"
            disabled={!!user}
            className="input mt-1.5 font-normal disabled:bg-slate-50"
            value={f.email}
            onChange={(e) => setF({ ...f, email: e.target.value })}
          />
        </Field>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Roles *</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {roles.data?.map((r) => (
            <label
              key={r.id}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                f.roleIds.includes(r.id)
                  ? "border-brand-600 bg-brand-50"
                  : "border-slate-200",
              )}
            >
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={f.roleIds.includes(r.id)}
                onChange={() => toggle(r.id)}
              />
              <span className="font-semibold">{r.name}</span>
              <span className="ml-auto text-xs text-slate-500">
                {r.slug === "super-admin" || r.slug === "school-admin"
                  ? "full access"
                  : `${r.permissions} permissions`}
              </span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          You can only give roles that do not allow more than you can do
          yourself. Several roles add their permissions together.
        </p>
      </fieldset>
      {!user && (
        <p className="text-xs text-slate-500">
          A temporary password is created and shown once. The person must change
          it at first sign-in.
        </p>
      )}
    </Modal>
  );
}

function CredsDialog({
  creds,
  onClose,
}: {
  creds: Creds;
  onClose: () => void;
}) {
  const text = `Email: ${creds.email}\nTemporary password: ${creds.tempPassword}`;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="card w-full max-w-sm p-6">
        <h2 className="text-lg font-bold">Sign-in details</h2>
        <p className="mt-1 text-sm text-slate-600">
          Give these to the person now. The password is shown only once and must
          be changed at first sign-in.
        </p>
        <pre className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-mono text-sm">
          {text}
        </pre>
        <div className="mt-5 flex justify-end gap-2">
          <button
            className="btn border border-slate-300"
            onClick={() => {
              navigator.clipboard?.writeText(text);
              toast.success("Copied");
            }}
          >
            <Copy size={15} />
            Copy
          </button>
          <button className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

interface Login {
  id: string;
  email: string;
  name: string | null;
  success: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

function LoginsTab() {
  const [q, setQ] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const params = {
    q: dq || undefined,
    success: success || undefined,
    page,
    pageSize: 30,
  };
  const list = useQuery({
    queryKey: ["admin", "logins", params],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<{
          data: {
            items: Login[];
            total: number;
            page: number;
            pageSize: number;
          };
        }>("/users/login-history", { params })
      ).data.data,
  });
  const d = list.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  return (
    <>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input pl-9"
            placeholder="Email"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="input"
          value={success}
          onChange={(e) => {
            setSuccess(e.target.value);
            setPage(1);
          }}
          aria-label="Result"
        >
          <option value="">All attempts</option>
          <option value="yes">Signed in</option>
          <option value="no">Failed</option>
        </select>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["When", "Email", "Result", "IP address", "Device"].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-slate-400"
                    size={18}
                  />
                </td>
              </tr>
            )}
            {d?.items.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No sign-in attempts.
                </td>
              </tr>
            )}
            {d?.items.map((l) => (
              <tr key={l.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-4 py-3 text-xs">
                  {new Date(l.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  {l.email}
                  {l.name && (
                    <span className="block text-xs text-slate-500">
                      {l.name}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      l.success
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-rose-100 text-rose-700",
                    )}
                  >
                    {l.success ? "Signed in" : "Failed"}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {l.ipAddress ?? "—"}
                </td>
                <td
                  className="max-w-xs truncate px-4 py-3 text-xs text-slate-500"
                  title={l.userAgent ?? ""}
                >
                  {l.userAgent ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {d && d.total > d.pageSize && (
          <div className="flex items-center justify-end gap-1 border-t border-line px-4 py-3 text-sm text-slate-600">
            <button
              className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2">
              Page {page} of {pages}
            </span>
            <button
              className="rounded-md p-2 hover:bg-slate-100 disabled:opacity-40"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
