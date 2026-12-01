import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { PackageForm } from "@/components/app/package-form";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { getCurrentCompany } from "@/lib/companies/queries";
import { listAgendaServices } from "@/lib/agenda/queries";
import { listServicePackages } from "@/lib/packages/queries";

export const metadata: Metadata = {
  title: "Pacotes de sessões",
};

export default async function PackagesPage() {
  const current = (await getCurrentCompany())!;
  const canManage = current.role === "owner" || current.role === "admin";
  const [models, services] = await Promise.all([listServicePackages(current.company.id), listAgendaServices(current.company.id)]);
  const catalog = services.map((service) => ({ id: service.id, name: service.name, sale_price: Number(service.sale_price) }));

  return (
    <div className="prime-module-page prime-module-page--servicos flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Serviços"
        title="Pacotes de sessões"
        description="Monte pacotes com várias sessões. O cliente paga uma vez e usa as sessões nos agendamentos."
        actions={
          <Link href="/app/servicos" className={cn(buttonVariants({ variant: "outline" }))}>
            ← Serviços
          </Link>
        }
      />

      {!canManage ? (
        <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm">
          Só o dono e os administradores criam ou alteram pacotes. Para vender um, abra o cliente e use a aba Pacotes.
        </p>
      ) : null}

      <section aria-labelledby="pacotes-lista" className="grid gap-3">
        <h2 id="pacotes-lista" className="font-semibold">Pacotes cadastrados</h2>
        {models.length === 0 ? (
          <p className="rounded-lg border bg-card/40 p-4 text-sm text-muted-foreground">Nenhum pacote ainda.{canManage ? " Crie o primeiro abaixo." : ""}</p>
        ) : (
          <ul className="grid gap-3">
            {models.map((model) => (
              <li key={model.id} className="rounded-lg border bg-card/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{model.name}</h3>
                  <span className="rounded-full border px-2 py-0.5 text-xs">{model.status === "active" ? "Ativo" : "Inativo"}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatCurrency(model.price)} · {model.validity_days ? `validade de ${model.validity_days} dias` : "sem validade"}
                </p>
                <p className="text-sm">{model.items.map((item) => `${item.sessions}× ${item.service_name}`).join(" + ")}</p>
                {canManage ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium">Editar</summary>
                    <div className="mt-3">
                      <PackageForm services={catalog} model={{ id: model.id, name: model.name, price: model.price, validity_days: model.validity_days, status: model.status, items: model.items }} />
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage ? (
        <section aria-labelledby="pacotes-novo" className="grid max-w-xl gap-3">
          <h2 id="pacotes-novo" className="font-semibold">Novo pacote</h2>
          {catalog.length === 0 ? (
            <p className="text-sm">Cadastre um serviço antes. <Link href="/app/servicos/novo" className="text-primary underline">Novo serviço</Link></p>
          ) : (
            <PackageForm services={catalog} />
          )}
        </section>
      ) : null}
    </div>
  );
}
