import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { Modal, Pill } from "@/features/transport/shared";
import { api, apiMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/store/auth";

interface Branch {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  isMain: boolean;
  isActive: boolean;
  users: number;
}

export default function BranchesPage() {
  const can = useAuth((s) => s.can);
  const q = useQuery({
    queryKey: ["admin", "branches"],
    queryFn: async () =>
      (await api.get<{ data: Branch[] }>("/settings/branches")).data.data,
  });
  const [dialog, setDialog] = useState<Branch | "new" | null>(null);
  return (
    <>
      <PageHeader
        title="Branch Management"
        subtitle="The campuses of your school. One of them is the main branch."
        actions={
          can("settings", "CREATE") && (
            <button className="btn-primary" onClick={() => setDialog("new")}>
              <Plus size={16} />
              Add branch
            </button>
          )
        }
      />
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              {["Branch", "Code", "Address", "Phone", "Users", "Status"].map(
                (h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3">
                    {h}
                  </th>
                ),
              )}
              <th />
            </tr>
          </thead>
          <tbody>
            {q.isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center">
                  <Loader2
                    className="mx-auto animate-spin text-slate-400"
                    size={18}
                  />
                </td>
              </tr>
            )}
            {q.data?.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No branches yet.
                </td>
              </tr>
            )}
            {q.data?.map((b) => (
              <tr
                key={b.id}
                className={cn(
                  "border-b border-line last:border-0",
                  !b.isActive && "text-slate-400",
                )}
              >
                <td className="px-4 py-3 font-semibold">
                  {b.name}
                  {b.isMain && (
                    <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                      Main
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                <td className="px-4 py-3">{b.address ?? "—"}</td>
                <td className="px-4 py-3">{b.phone ?? "—"}</td>
                <td className="px-4 py-3">{b.users}</td>
                <td className="px-4 py-3">
                  <Pill on={b.isActive} />
                </td>
                <td className="px-4 py-2 text-right">
                  {can("settings", "EDIT") && (
                    <button
                      className="rounded-md p-2 text-slate-500 hover:bg-slate-100"
                      onClick={() => setDialog(b)}
                      aria-label={`Edit ${b.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialog && (
        <BranchDialog
          branch={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

function BranchDialog({
  branch,
  onClose,
}: {
  branch: Branch | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: branch?.name ?? "",
    code: branch?.code ?? "",
    address: branch?.address ?? "",
    phone: branch?.phone ?? "",
    isMain: branch?.isMain ?? false,
    isActive: branch?.isActive ?? true,
  });
  const save = useMutation({
    mutationFn: () =>
      branch
        ? api.put(`/settings/branches/${branch.id}`, f)
        : api.post("/settings/branches", f),
    onSuccess: () => {
      toast.success("Branch saved");
      qc.invalidateQueries({ queryKey: ["admin", "branches"] });
      onClose();
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  return (
    <Modal
      title={branch ? "Edit branch" : "Add branch"}
      onClose={onClose}
      onSubmit={() => save.mutate()}
      busy={save.isPending}
    >
      <Field label="Branch name *">
        <input
          required
          className="input mt-1.5 font-normal"
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
      </Field>
      <Field label="Code *">
        <input
          required
          className="input mt-1.5 font-normal uppercase"
          placeholder="NORTH"
          maxLength={10}
          value={f.code}
          onChange={(e) => setF({ ...f, code: e.target.value })}
        />
      </Field>
      <Field label="Address">
        <input
          className="input mt-1.5 font-normal"
          value={f.address}
          onChange={(e) => setF({ ...f, address: e.target.value })}
        />
      </Field>
      <Field label="Phone">
        <input
          className="input mt-1.5 font-normal"
          value={f.phone}
          onChange={(e) => setF({ ...f, phone: e.target.value })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={f.isMain}
          disabled={branch?.isMain}
          onChange={(e) => setF({ ...f, isMain: e.target.checked })}
        />
        Main branch
      </label>
      {branch && !branch.isMain && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={f.isActive}
            onChange={(e) => setF({ ...f, isActive: e.target.checked })}
          />
          Active
        </label>
      )}
    </Modal>
  );
}
