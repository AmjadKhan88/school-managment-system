import { CrudPage } from "@/features/academics/CrudPage";

interface Supplier {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export default function SuppliersPage() {
  return (
    <CrudPage<Supplier>
      title="Suppliers"
      subtitle="Where the school buys its supplies."
      endpoint="/inventory/suppliers"
      noun="Supplier"
      permission="inventory"
      columns={[
        {
          header: "Supplier",
          render: (r) => <span className="font-semibold">{r.name}</span>,
        },
        { header: "Contact", render: (r) => r.contactPerson ?? "—" },
        { header: "Phone", render: (r) => r.phone ?? "—" },
        { header: "Email", render: (r) => r.email ?? "—" },
      ]}
      fields={[
        { name: "name", label: "Supplier name" },
        { name: "contactPerson", label: "Contact person", required: false },
        { name: "phone", label: "Phone", required: false },
        { name: "email", label: "Email", required: false },
        { name: "address", label: "Address", required: false },
      ]}
      toForm={(r) => ({
        name: r.name,
        contactPerson: r.contactPerson ?? "",
        phone: r.phone ?? "",
        email: r.email ?? "",
        address: r.address ?? "",
      })}
      toPayload={(v) => ({
        name: v.name,
        contactPerson: v.contactPerson,
        phone: v.phone,
        email: v.email,
        address: v.address,
      })}
    />
  );
}
