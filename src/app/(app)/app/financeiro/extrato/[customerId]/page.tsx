import type { Metadata } from "next";
import { AgendaPrintActions } from "@/components/app/agenda-print-actions";
import { NoAccess } from "@/components/app/no-access";
import { getCurrentCompany } from "@/lib/companies/queries";
import { listAccountsReceivable } from "@/lib/finance/queries";
import { groupByCustomer, saleDate } from "@/lib/finance/collections";
import { nouns } from "@/config/niche-labels";
import { can } from "@/lib/permissions/matrix";
import { todayDateSaoPaulo } from "@/lib/timezone";

export const metadata: Metadata = { title: "Extrato do cliente" };

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Extrato do que o cliente deve, para imprimir ou salvar em PDF pelo navegador (mesma folha da Agenda do dia). */
export default async function CustomerStatementPage({ params }: { params: Promise<{ customerId: string }> }) {
  const current = (await getCurrentCompany())!;
  if (!can(current.role, "finance.view")) return <NoAccess area="o Financeiro" />;
  const { customerId } = await params;
  // O id do endereço só filtra a lista da própria empresa; não vira consulta.
  const debt = groupByCustomer(await listAccountsReceivable(current.company.id)).find((row) => row.customerId === customerId);

  return (
    <div className="print-sheet fixed inset-0 z-[100] overflow-auto bg-white p-6 text-black">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .print-sheet, .print-sheet * { visibility: visible !important; }
          .print-sheet { position: absolute !important; inset: 0 !important; overflow: visible !important; padding: 0 !important; }
          .no-print { display: none !important; }
          @page { margin: 12mm; }
        }
      `}</style>

      <AgendaPrintActions backHref="/app/financeiro?view=receber" backLabel="Voltar para as cobranças" />

      <header className="mb-4 border-b border-zinc-300 pb-3">
        <p className="text-xs uppercase tracking-wide text-zinc-500">{current.company.name} · Extrato em aberto</p>
        <h1 className="text-xl font-semibold">{debt ? debt.name : "Nada em aberto"}</h1>
        <p className="text-sm text-zinc-600">
          Posição em {todayDateSaoPaulo().split("-").reverse().join("/")}
          {debt?.phone ? ` · ${debt.phone}` : ""}
        </p>
      </header>

      {debt ? (
        <>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-400 text-left text-xs uppercase text-zinc-600">
                <th className="py-1.5 pr-3">Data</th>
                <th className="py-1.5 pr-3">Venda</th>
                <th className="py-1.5 pr-3 text-right">Total</th>
                <th className="py-1.5 pr-3 text-right">Pago</th>
                <th className="py-1.5 text-right">Falta</th>
              </tr>
            </thead>
            <tbody>
              {debt.sales.map((sale) => (
                <tr key={sale.sale_id} className="border-b border-zinc-200 align-top break-inside-avoid">
                  <td className="whitespace-nowrap py-1.5 pr-3">{saleDate(sale.sold_at)}</td>
                  <td className="py-1.5 pr-3">
                    {sale.sale_id.slice(0, 8).toUpperCase()}
                    {sale.items ? <span className="block text-xs text-zinc-500">{sale.items}</span> : null}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-right">{money(sale.total_amount)}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-right">{money(sale.paid_amount)}</td>
                  <td className="whitespace-nowrap py-1.5 text-right font-medium">{money(sale.outstanding_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <footer className="mt-4 flex justify-end border-t border-zinc-300 pt-3 text-sm">
            <span>Total em aberto: <strong>{money(debt.total)}</strong></span>
          </footer>
        </>
      ) : (
        <p className="py-10 text-center text-zinc-500">Este cliente não tem {nouns(current.company.niche).sales} em aberto.</p>
      )}
    </div>
  );
}
