/**
 * Pacotes de sessões: leitura do que vem do formulário e contas de exibição. Funções puras, com teste unitário.
 * O banco confere tudo de novo; aqui é a tradução do que foi digitado e a prévia.
 */

export const MAX_PACKAGE_ITEMS = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PackageItemInput {
  service_id: string;
  sessions: number;
}

/** Linhas do formulário do modelo (JSON): [{ service_id, sessions }]. Linha sem serviço escolhido é ignorada. */
export function parsePackageItems(raw: string): { items: PackageItemInput[] } | { error: string } {
  let rows: unknown;
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    return { error: "Serviços do pacote inválidos." };
  }
  if (!Array.isArray(rows)) return { error: "Serviços do pacote inválidos." };
  const items: PackageItemInput[] = [];
  for (const entry of rows) {
    const row = (entry ?? {}) as { service_id?: unknown; sessions?: unknown };
    const serviceId = String(row.service_id ?? "");
    if (!serviceId) continue;
    const sessions = String(row.sessions ?? "").trim();
    if (!UUID.test(serviceId) || !/^\d{1,2}$/.test(sessions) || Number(sessions) < 1) return { error: "Informe de 1 a 99 sessões em cada serviço." };
    if (items.some((item) => item.service_id === serviceId)) return { error: "Há um serviço repetido no pacote." };
    items.push({ service_id: serviceId, sessions: Number(sessions) });
  }
  if (items.length < 1 || items.length > MAX_PACKAGE_ITEMS) return { error: `Inclua de 1 a ${MAX_PACKAGE_ITEMS} serviços no pacote.` };
  return { items };
}

/** Quanto custaria comprar as mesmas sessões avulsas (preço de tabela), em reais com centavos certos. */
export function listPrice(items: readonly { sessions: number; sale_price: number }[]): number {
  return Math.round(items.reduce((total, item) => total + Math.round(item.sale_price * 100) * item.sessions, 0)) / 100;
}

/** Saldo que o cliente ainda pode usar num novo agendamento. */
export interface UsableCredit {
  credit_id: string;
  service_id: string;
  package_name: string;
  remaining: number;
  expires_on: string | null;
}

export type PackageState = "active" | "expired" | "closed" | "cancelled";

/** Estado para mostrar: um pacote ativo cuja validade já passou aparece como vencido. `today` é AAAA-MM-DD. */
export function packageState(pack: { status: string; expires_on: string | null }, today: string): PackageState {
  if (pack.status === "closed") return "closed";
  if (pack.status === "cancelled") return "cancelled";
  return pack.expires_on && pack.expires_on < today ? "expired" : "active";
}

export const PACKAGE_STATE_LABELS: Record<PackageState, string> = {
  active: "Ativo",
  expired: "Vencido",
  closed: "Encerrado",
  cancelled: "Venda cancelada",
};

/** "3 restantes de 4 (1 usada, 0 agendadas)" */
export function describeBalance(credit: { sessions: number; used: number; reserved: number; remaining: number }): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return `${plural(credit.remaining, "restante", "restantes")} de ${credit.sessions} (${plural(credit.used, "usada", "usadas")}, ${plural(credit.reserved, "agendada", "agendadas")})`;
}
