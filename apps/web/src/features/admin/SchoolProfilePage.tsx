import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/features/students/shared";
import { api, apiMessage } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { applyProfile, SchoolProfile } from "./settingsShared";

/** Shrinks the picked image in the browser so it is small enough to store. */
async function toDataUrl(file: File, max = 256) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

export default function SchoolProfilePage() {
  const can = useAuth((s) => s.can);
  const editable = can("settings", "EDIT");
  const q = useQuery({
    queryKey: ["admin", "school"],
    queryFn: async () =>
      (await api.get<{ data: SchoolProfile }>("/settings/school")).data.data,
  });
  const [f, setF] = useState({
    name: "",
    address: "",
    phone: "",
    email: "",
    website: "",
    registrationNo: "",
    principalName: "",
    tagline: "",
  });
  const [logo, setLogo] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!q.data) return;
    const d = q.data;
    setF({
      name: d.name,
      address: d.address ?? "",
      phone: d.phone ?? "",
      email: d.email ?? "",
      website: d.website ?? "",
      registrationNo: d.registrationNo,
      principalName: d.principalName,
      tagline: d.tagline,
    });
    setLogo(d.logoUrl);
  }, [q.data]);

  const save = useMutation({
    mutationFn: async () =>
      (await api.put<{ data: SchoolProfile }>("/settings/school", f)).data.data,
    onSuccess: (p) => {
      applyProfile(p);
      toast.success("School profile saved");
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const upload = useMutation({
    mutationFn: async (picked: File) =>
      (
        await api.post<{ data: SchoolProfile }>("/settings/school/logo", {
          dataUrl: await toDataUrl(picked),
        })
      ).data.data,
    onSuccess: (p) => {
      setLogo(p.logoUrl);
      applyProfile(p);
      toast.success("Logo updated");
    },
    onError: (e) => toast.error(apiMessage(e, "Could not use that image")),
  });
  const remove = useMutation({
    mutationFn: async () =>
      (await api.delete<{ data: SchoolProfile }>("/settings/school/logo")).data
        .data,
    onSuccess: (p) => {
      setLogo(null);
      applyProfile(p);
      toast.success("Logo removed");
    },
    onError: (e) => toast.error(apiMessage(e)),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  if (q.isLoading)
    return <Loader2 className="mx-auto mt-10 animate-spin text-slate-400" />;
  return (
    <>
      <PageHeader
        title="School Profile"
        subtitle="Your school's name, logo and contact details. They appear on the menu, the parent portal and printed receipts."
      />
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <section className="card self-start p-5 text-center">
          <div className="mx-auto grid h-32 w-32 place-items-center rounded-2xl border border-line bg-slate-50">
            {logo ? (
              <img
                src={logo}
                alt="School logo"
                className="max-h-28 max-w-28 object-contain"
              />
            ) : (
              <ImagePlus className="text-slate-300" size={36} />
            )}
          </div>
          {editable && (
            <div className="mt-4 flex justify-center gap-2">
              <input
                ref={file}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const p = e.target.files?.[0];
                  if (p) upload.mutate(p);
                  e.target.value = "";
                }}
              />
              <button
                className="btn border border-slate-300"
                disabled={upload.isPending}
                onClick={() => file.current?.click()}
              >
                {upload.isPending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ImagePlus size={16} />
                )}
                {logo ? "Change" : "Upload logo"}
              </button>
              {logo && (
                <button
                  className="btn border border-rose-300 text-rose-600"
                  disabled={remove.isPending}
                  onClick={() =>
                    window.confirm("Remove the logo?") && remove.mutate()
                  }
                >
                  <Trash2 size={15} />
                  Remove
                </button>
              )}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            PNG, JPG or WebP. It is resized to fit automatically. A square logo
            with a plain or transparent background looks best.
          </p>
        </section>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="card space-y-4 p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="School name *" className="sm:col-span-2">
              <input
                required
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.name}
                onChange={set("name")}
              />
            </Field>
            <Field label="Tagline (shown under the name in the menu)">
              <input
                disabled={!editable}
                maxLength={60}
                className="input mt-1.5 font-normal"
                value={f.tagline}
                onChange={set("tagline")}
              />
            </Field>
            <Field label="Principal">
              <input
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.principalName}
                onChange={set("principalName")}
              />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <input
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.address}
                onChange={set("address")}
              />
            </Field>
            <Field label="Phone">
              <input
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.phone}
                onChange={set("phone")}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.email}
                onChange={set("email")}
              />
            </Field>
            <Field label="Website">
              <input
                disabled={!editable}
                className="input mt-1.5 font-normal"
                placeholder="https://"
                value={f.website}
                onChange={set("website")}
              />
            </Field>
            <Field label="Registration number">
              <input
                disabled={!editable}
                className="input mt-1.5 font-normal"
                value={f.registrationNo}
                onChange={set("registrationNo")}
              />
            </Field>
          </div>
          {editable && (
            <div className="flex justify-end">
              <button className="btn-primary" disabled={save.isPending}>
                {save.isPending && (
                  <Loader2 size={15} className="animate-spin" />
                )}
                Save profile
              </button>
            </div>
          )}
        </form>
      </div>
    </>
  );
}
