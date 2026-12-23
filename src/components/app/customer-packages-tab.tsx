import Link from "next/link";
import { PackageAdminForms } from "@/components/app/package-admin-forms";
import { SellPackageForm } from "@/components/app/sell-package-form";
import { formatCurrency, formatDate } from "@/lib/format";
import { describeBalance, PACKAGE_STATE_LABELS, packageState } from "@/lib/packages/parse";
import type { CustomerPackage, PackageModel } from "@/lib/packages/queries";
import { todayDateSaoPaulo } from "@/lib/timezone";

/** Aba Pacotes da ficha do cliente: saldo de cada pacote, venda de um novo e (dono/admin) prorrogar ou encerrar. */
export function CustomerPackagesTab({
  customerId,
  customerActive,
  models,
  packages,
  canManage,
  saleWord = { sale: "venda", g: "a" },
}: {
  customerId: string;
  customerActive: boolean;
  models: PackageModel[];
  packages: CustomerPackage[];
  canManage: boolean;
  /** A palavra do ramo para a cobrança (venda, atendimento…); `g` é "o" ou "a". */
  saleWord?: { sale: string; g: string };
}) {
  const today = todayDateSaoPaulo();

  return (
    <div className="grid gap-6">
      {customerActive ? (
        models.length ? (
          <SellPackageForm
            customerId={customerId}
            models={models.map((model) => ({ id: model.id, name: model.name, price: model.price, validity_days: model.validity_days, items: model.items }))}
          />
        ) : (
          <p className="rounded-lg border bg-card/40 p-4 text-sm text-muted-foreground">
            Nenhum pacote ativo para vender. {canManage ? <Link href="/app/servicos/pacotes" className="text-primary underline">Criar um pacote</Link> : "Peça ao dono para criar um em Serviços › Pacotes."}
          </p>
        )
      ) : (
        <p className="rounded-lg border bg-card/40 p-4 text-sm text-muted-foreground">Reative o cliente para vender um novo pacote.</p>
      )}

      <section aria-labelledby="pacotes-do-cliente" className="grid gap-3">
        <h2 id="pacotes-do-cliente" className="font-semibold">Pacotes do cliente</h2>
        {packages.length === 0 ? (
          <p className="text-sm text-muted-foreground">Este cliente ainda não comprou pacotes. Para usar as sessões, escolha o cliente em Novo agendamento: o pacote aparece sozinho.</p>
        ) : (
          packages.map((pack) => {
            const state = packageState(pack, today);
            return (
              <article key={pack.id} className="rounded-lg border bg-card/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{pack.name}</h3>
                  <span className="rounded-full border px-2 py-0.5 text-xs">{PACKAGE_STATE_LABELS[state]}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatCurrency(pack.price)} · comprado em {formatDate(pack.created_at)} ·{" "}
                  {pack.expires_on ? `vence em ${formatDate(pack.expires_on)}` : "sem validade"} ·{" "}
                  <Link href={`/app/vendas/${pack.sale_id}`} className="text-primary underline-offset-2 hover:underline">Ver {saleWord.g} {saleWord.sale}</Link>
                </p>
                <ul className="mt-2 grid gap-1 text-sm">
                  {pack.credits.map((credit) => (
                    <li key={credit.id}>
                      <span className="font-medium">{credit.service_name}:</span> {describeBalance(credit)}
                    </li>
                  ))}
                </ul>
                {pack.closed_reason ? <p className="mt-2 text-xs text-muted-foreground">Motivo: {pack.closed_reason}</p> : null}
                {canManage && pack.status === "active" ? <PackageAdminForms packageId={pack.id} minDate={today} unpaid={pack.unpaid} /> : null}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
