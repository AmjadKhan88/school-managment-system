import { useAuth } from "@/store/auth";

/** Logo, name, address and contact line for the top of receipts, vouchers and other printouts. */
export function SchoolLetterhead({
  title,
  className = "",
}: {
  title?: string;
  className?: string;
}) {
  const user = useAuth((s) => s.user);
  if (!user) return null;
  const s = user.school;
  const contact = [s.address, s.phone, s.email].filter(Boolean).join(" · ");
  const reg = user.settings.registrationNo;
  return (
    <div className={`text-center ${className}`}>
      {s.logoUrl && (
        <img
          src={s.logoUrl}
          alt=""
          className="mx-auto mb-1 h-12 w-auto object-contain"
        />
      )}
      <p className="text-lg font-extrabold text-ink-950">{s.name}</p>
      {contact && <p className="text-xs text-slate-500">{contact}</p>}
      {reg && (
        <p className="text-[11px] text-slate-400">Registration no {reg}</p>
      )}
      {title && (
        <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </p>
      )}
    </div>
  );
}
