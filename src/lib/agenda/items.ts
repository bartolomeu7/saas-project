/**
 * Itens do atendimento (comanda): contas e conferências puras, usadas pelo formulário e pela ação do servidor.
 * O banco confere tudo de novo e é quem calcula o que fica gravado; aqui é a prévia e a tradução do que foi digitado.
 */

import { parseMoneyInput } from "../parse-money.ts";

export const MAX_ITEMS = 20;

/** Uma linha do formulário. `key` é "service:<id>" ou "product:<id>"; preço vazio = o cadastrado. */
export interface ItemRow {
  key: string;
  quantity: string;
  price: string;
  /** sessão de um pacote do cliente (id do saldo): já foi paga, preço 0 e quantidade 1 */
  credit?: string;
}

export interface SavedItem {
  item_type: "service" | "product";
  service_id: string | null;
  product_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  duration_minutes: number;
  position: number;
  package_credit_id?: string | null;
  /** só nas faltas: a sessão foi descontada do pacote */
  package_charged?: boolean;
}

export interface ItemCatalog {
  services: { id: string; name: string; duration_minutes: number; sale_price: number }[];
  products: { id: string; name: string; sale_price: number }[];
  links: { professional_id: string; service_id: string; duration_override_minutes: number | null; price_override: number | null }[];
}

export interface ItemPayload {
  type: "service" | "product";
  id: string;
  quantity: string;
  unit_price?: string;
  package_credit_id?: string;
}

/** Preço e duração cadastrados para a linha (do profissional, na falta o do serviço). */
export function itemDefaults(key: string, professionalId: string, catalog: ItemCatalog): { price: number; minutes: number } {
  const [type, id] = key.split(":");
  if (type === "product") return { price: catalog.products.find((row) => row.id === id)?.sale_price ?? 0, minutes: 0 };
  const service = catalog.services.find((row) => row.id === id);
  const link = catalog.links.find((row) => row.professional_id === professionalId && row.service_id === id);
  return {
    price: link?.price_override ?? service?.sale_price ?? 0,
    minutes: link?.duration_override_minutes ?? service?.duration_minutes ?? 0,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const amount = (quantity: string) => Number((quantity.trim() || "1").replace(",", "."));

/** Prévia do total e da duração. Linha sem item escolhido não conta. Soma em centavos, uma linha por vez. */
export function itemTotals(rows: readonly ItemRow[], professionalId: string, catalog: ItemCatalog): { total: number; minutes: number; invalid: boolean } {
  let cents = 0;
  let minutes = 0;
  // preço ou quantidade ilegível: a tela não mostra um total que não vai valer
  let invalid = false;
  for (const row of rows) {
    if (!row.key) continue;
    const defaults = itemDefaults(row.key, professionalId, catalog);
    const quantity = amount(row.quantity);
    const typed = row.credit || !row.price.trim() ? null : parseMoneyInput(row.price);
    if (!row.credit && row.price.trim() && (typed === null || typed < 0)) invalid = true;
    const price = row.credit ? 0 : row.price.trim() ? typed ?? 0 : defaults.price;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      invalid = true;
      continue;
    }
    cents += Math.round(quantity * price * 100);
    minutes += defaults.minutes * Math.trunc(quantity);
  }
  return { total: cents / 100, minutes, invalid };
}

/** O que veio do formulário (JSON) no formato da função do banco. Linhas sem item escolhido são ignoradas. */
export function parseItemRows(raw: string): { items: ItemPayload[] } | { error: string } {
  if (!raw.trim()) return { items: [] };
  let rows: unknown;
  try {
    rows = JSON.parse(raw);
  } catch {
    return { error: "Itens inválidos." };
  }
  if (!Array.isArray(rows)) return { error: "Itens inválidos." };
  const items: ItemPayload[] = [];
  for (const entry of rows) {
    const row = (entry ?? {}) as Partial<Record<keyof ItemRow, unknown>>;
    const key = String(row.key ?? "");
    if (!key) continue;
    const match = /^(service|product):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(key);
    if (!match) return { error: "Itens inválidos." };
    const quantity = (String(row.quantity ?? "").trim() || "1").replace(",", ".");
    if (!/^\d{1,4}(\.\d{1,3})?$/.test(quantity) || Number(quantity) <= 0) return { error: "Quantidade inválida num dos itens." };
    const credit = String(row.credit ?? "");
    if (credit) {
      if (match[1] !== "service" || !UUID.test(credit) || Number(quantity) !== 1) return { error: "Itens inválidos." };
      items.push({ type: "service", id: match[2]!, quantity: "1", package_credit_id: credit });
      continue;
    }
    const typed = String(row.price ?? "").trim();
    let unit: string | undefined;
    if (typed) {
      const value = parseMoneyInput(typed);
      if (value === null || value < 0 || value > 999_999_999.99) return { error: "Preço inválido num dos itens." };
      unit = value.toFixed(2);
    }
    items.push({ type: match[1] as ItemPayload["type"], id: match[2]!, quantity, ...(unit === undefined ? {} : { unit_price: unit }) });
  }
  if (items.length > MAX_ITEMS) return { error: `Um atendimento aceita no máximo ${MAX_ITEMS} itens.` };
  return { items };
}

/** Linhas para editar um atendimento: a lista salva ou, nos antigos, o serviço único com o preço dele. */
export function rowsFromAppointment(appointment: { service_id: string; price: number; items?: SavedItem[] }): ItemRow[] {
  const text = (value: number) => String(Number(value)).replace(".", ",");
  if (!appointment.items?.length) return [{ key: `service:${appointment.service_id}`, quantity: "1", price: text(appointment.price) }];
  return [...appointment.items]
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      key: `${item.item_type}:${item.service_id ?? item.product_id}`,
      quantity: text(item.quantity),
      price: text(item.unit_price),
      ...(item.package_credit_id ? { credit: item.package_credit_id } : {}),
    }));
}

/** O atendimento usa alguma sessão de pacote? */
export const hasPackageItems = (items: readonly SavedItem[] | null | undefined) => Boolean(items?.some((item) => item.package_credit_id));

/** Só sessões de pacote: nada a cobrar, e concluir não gera venda. */
export const isPackageOnly = (items: readonly SavedItem[] | null | undefined) => Boolean(items?.length) && items!.every((item) => item.package_credit_id);

/** Nomes dos serviços do atendimento, para o calendário e a mensagem ("Lavagem + Cera"). */
export function serviceNames(items: readonly SavedItem[] | null | undefined, fallback: string | null): string | null {
  const names = [...(items ?? [])]
    .filter((item) => item.item_type === "service")
    .sort((a, b) => a.position - b.position)
    .map((item) => (Number(item.quantity) > 1 ? `${Number(item.quantity)}× ${item.description}` : item.description));
  return names.length ? names.join(" + ") : fallback;
}
