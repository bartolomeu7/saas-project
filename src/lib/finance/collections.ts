/** Financeiro — cobranças agrupadas por cliente: contas puras (sem banco), usadas pela tela, pelo extrato e pelos testes. */

import type { AccountReceivable } from "../../types/finance.ts";
import { messageKind, renderTemplate } from "../messages/templates.ts";

export interface CustomerDebt {
  customerId: string | null;
  name: string;
  phone: string | null;
  /** só dígitos, com o 55; null quando o cliente não tem número brasileiro válido */
  whatsapp: string | null;
  total: number;
  /** data da venda em aberto mais antiga */
  since: string;
  sales: AccountReceivable[];
}

const NO_CUSTOMER = "Venda sem cliente";
const MAX_LINES = 10;

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const saleDate = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Um item por cliente, quem deve há mais tempo primeiro; vendas sem cliente ficam no fim, juntas. */
export function groupByCustomer(rows: readonly AccountReceivable[], noCustomerName: string = NO_CUSTOMER): CustomerDebt[] {
  const groups = new Map<string, CustomerDebt>();
  for (const row of [...rows].sort((a, b) => a.sold_at.localeCompare(b.sold_at))) {
    const key = row.customer_id ?? "";
    const group = groups.get(key) ?? {
      customerId: row.customer_id,
      name: row.customer_id ? row.customer_name ?? "Cliente" : noCustomerName,
      phone: row.customer_phone ?? null,
      whatsapp: row.customer_whatsapp ?? null,
      total: 0,
      since: row.sold_at,
      sales: [],
    };
    // soma em centavos: 0,1 + 0,2 não pode virar 0,30000000000000004
    group.total = (Math.round(group.total * 100) + Math.round(row.outstanding_amount * 100)) / 100;
    group.sales.push(row);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => Number(!a.customerId) - Number(!b.customerId) || a.since.localeCompare(b.since));
}

/** Busca por nome (sem diferenciar acento) ou por pelo menos 3 dígitos do telefone/WhatsApp. */
export function filterDebts(debts: readonly CustomerDebt[], query: string): CustomerDebt[] {
  const text = plain(query);
  if (!text) return [...debts];
  const digits = /^[\d\s()+.-]+$/.test(text) ? text.replace(/\D/g, "") : "";
  return debts.filter(
    (debt) =>
      plain(debt.name).includes(text) ||
      (digits.length >= 3 && [debt.phone, debt.whatsapp].some((value) => (value ?? "").replace(/\D/g, "").includes(digits)))
  );
}

export function chargeMessage(debt: CustomerDebt, companyName: string, template?: string): string {
  const first = debt.name.trim().split(/\s+/)[0];
  const lines = debt.sales
    .slice(0, MAX_LINES)
    .map((sale) => `• ${saleDate(sale.sold_at)}${sale.items ? ` (${sale.items})` : ""}: ${money(sale.outstanding_amount)}`);
  const rest = debt.sales.length - lines.length;
  if (rest > 0) lines.push(`• e mais ${rest} ${rest === 1 ? "venda" : "vendas"}`);
  return renderTemplate(template ?? messageKind("charge")!.defaultBody, {
    nome: first,
    empresa: companyName,
    itens: lines.join("\n"),
    total: money(debt.total),
  });
}

/** Link do WhatsApp com a cobrança pronta (a pessoa confere e envia); null sem cliente ou sem número válido. */
export function chargeLink(debt: CustomerDebt, companyName: string, template?: string): string | null {
  if (!debt.customerId || !debt.whatsapp) return null;
  return `https://wa.me/${debt.whatsapp}?text=${encodeURIComponent(chargeMessage(debt, companyName, template))}`;
}
