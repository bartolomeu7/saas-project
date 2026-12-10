import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentCompany } from "@/lib/companies/queries";
import { can } from "@/lib/permissions/matrix";
import { NoAccess } from "@/components/app/no-access";
import { getSupplierById } from "@/lib/suppliers/queries";
import { updateSupplierAction, toggleSupplierAction } from "@/lib/suppliers/actions";
import { SupplierForm } from "@/components/app/supplier-form";
import { SupplierPurchases } from "@/components/app/supplier-purchases";
import { getSupplierPurchases } from "@/lib/purchases/queries";
import { ConfirmActionForm } from "@/components/app/confirm-dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fornecedor" };

export default async function SupplierDetailPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const current = (await getCurrentCompany())!;
  if (!can(current.role, "suppliers.view")) return <NoAccess area="os Fornecedores" />;
  const supplier = await getSupplierById(current.company.id, params.id);
  if (!supplier) return <div className="px-4 py-10 text-center">Fornecedor não encontrado.</div>;

  const purchases = can(current.role, "purchases.view") ? await getSupplierPurchases(current.company.id, supplier.id) : undefined;

  const defaultValues = {
    name: supplier.name,
    legal_name: supplier.legal_name ?? "",
    document: supplier.document ?? "",
    email: supplier.email ?? "",
    phone: supplier.phone ?? "",
    whatsapp: supplier.whatsapp ?? "",
    address: supplier.address ?? "",
    address_number: supplier.address_number ?? "",
    complement: supplier.complement ?? "",
    neighborhood: supplier.neighborhood ?? "",
    city: supplier.city ?? "",
    state: supplier.state ?? "",
    postal_code: supplier.postal_code ?? "",
    notes: supplier.notes ?? "",
    status: supplier.status,
  };

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/app/fornecedores" className="text-sm text-muted-foreground hover:underline">← Fornecedores</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{supplier.name}</h1>
          <p className="text-sm text-muted-foreground">{supplier.status === "active" ? "Fornecedor ativo" : "Fornecedor inativo"}</p>
        </div>
        <ConfirmActionForm
          label={supplier.status === "active" ? "Inativar" : "Reativar"}
          title={supplier.status === "active" ? "Inativar este fornecedor?" : "Reativar este fornecedor?"}
          description={
            supplier.status === "active"
              ? "Ele deixa de aparecer para novos pedidos de compra. Você pode reativar depois."
              : "Ele volta a aparecer para novos pedidos de compra."
          }
          triggerClassName={cn(buttonVariants({ variant: "outline" }), "hover:no-underline")}
          action={async () => {
            "use server";
            await toggleSupplierAction(supplier.id, supplier.status === "active" ? "inactive" : "active");
          }}
        />
      </div>
      {purchases !== undefined && <SupplierPurchases data={purchases} />}
      <div className="max-w-4xl">
        <SupplierForm action={updateSupplierAction.bind(null, supplier.id)} defaultValues={defaultValues} submitLabel="Salvar alterações" />
      </div>
    </div>
  );
}
