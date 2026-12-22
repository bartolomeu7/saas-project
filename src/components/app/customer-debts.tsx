import Link from "next/link";
import { FileText, MessageCircle } from "lucide-react";
import { SalePaymentForm } from "@/components/app/finance-action-forms";
import { chargeLink, saleDate, type CustomerDebt } from "@/lib/finance/collections";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const action = "inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium";

/** Um cartão por cliente: quanto deve, desde quando, cobrança pronta, extrato e o recebimento de cada venda. */
export function CustomerDebts({
  debts,
  companyName,
  canOperate,
  template,
  sale = "venda",
  sales = "vendas",
}: {
  debts: CustomerDebt[];
  companyName: string;
  canOperate: boolean;
  /** mensagem de cobrança personalizada */
  template?: string;
  /** Como o ramo chama a venda, no singular e no plural. */
  sale?: string;
  sales?: string;
}) {
  return (
    <ul className="grid gap-3">
      {debts.map((debt) => {
        const link = chargeLink(debt, companyName, template);
        const count = debt.sales.length;
        return (
          <li key={debt.customerId ?? "sem-cliente"} className="rounded-xl border border-border bg-card/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-semibold">
                  {debt.customerId ? <Link href={`/app/clientes/${debt.customerId}`} className="hover:underline">{debt.name}</Link> : debt.name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {count} {count === 1 ? sale : sales} em aberto · desde {saleDate(debt.since)}
                  {debt.phone ? ` · ${debt.phone}` : ""}
                </p>
              </div>
              <p className="text-lg font-semibold">{money(debt.total)}</p>
            </div>

            {debt.customerId ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className={`${action} border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20`}>
                    <MessageCircle aria-hidden className="h-4 w-4" />
                    Cobrar no WhatsApp
                    <span className="sr-only"> {debt.name} (abre em nova aba)</span>
                  </a>
                ) : (
                  <Link href={`/app/clientes/${debt.customerId}`} className={`${action} border-dashed text-muted-foreground`}>
                    Cadastrar WhatsApp para cobrar
                  </Link>
                )}
                <Link href={`/app/financeiro/extrato/${debt.customerId}`} className={`${action} hover:bg-muted/40`}>
                  <FileText aria-hidden className="h-4 w-4" />
                  Extrato
                </Link>
              </div>
            ) : null}

            <details className="mt-3" open={debts.length === 1}>
              <summary className="cursor-pointer text-sm font-medium">{canOperate ? "Ver vendas e receber" : "Ver vendas"}</summary>
              <ul className="mt-2 divide-y border-t">
                {debt.sales.map((sale) => (
                  <li key={sale.sale_id} className="grid gap-2 py-3 lg:grid-cols-[1fr_auto] lg:items-start">
                    <div className="min-w-0 text-sm">
                      <p>
                        <Link href={`/app/vendas/${sale.sale_id}`} className="font-medium hover:underline">{sale.sale_id.slice(0, 8).toUpperCase()}</Link>
                        {" · "}{saleDate(sale.sold_at)}
                      </p>
                      {sale.items ? <p className="truncate text-muted-foreground">{sale.items}</p> : null}
                      <p className="text-muted-foreground">
                        Total {money(sale.total_amount)} · recebido {money(sale.paid_amount)} · <strong className="text-foreground">falta {money(sale.outstanding_amount)}</strong>
                      </p>
                    </div>
                    {canOperate ? <SalePaymentForm saleId={sale.sale_id} balance={sale.outstanding_amount} /> : null}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
