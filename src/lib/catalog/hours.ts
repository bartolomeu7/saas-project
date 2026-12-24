/**
 * Catálogo público: horário de funcionamento e "Sobre a loja" (tempo estimado, endereço). Tipos e textos (sem imports: página, formulário e testes usam).
 * Quem decide se está aberto é o banco (`catalog_hours_state`, hora de Brasília); aqui só se escreve o resultado.
 */

/** Um dia: null = fechado. Fechamento menor ou igual à abertura = vira a meia-noite. */
export type HoursDay = { open: string; close: string } | null;

/** Resposta de `catalog_hours_state`: sem horário cadastrado vem só `configured: false`. */
export interface HoursState {
  configured: boolean;
  open?: boolean;
  closes?: string;
  opens?: string;
  /** Daqui a quantos dias abre (0 = hoje mais tarde, 7 = mesmo dia da semana que vem). */
  days?: number;
  weekday?: number;
}

/** O banco guarda domingo = 0. */
export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
/** Ordem na tela: segunda a domingo. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const EMPTY_WEEK: HoursDay[] = [null, null, null, null, null, null, null];

/** Endereço da empresa que a loja resolveu mostrar (a vitrine só o devolve se ela mandou). */
export interface StoreAddress {
  street: string;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
}

/** "Rua das Flores, 10 - Sala 2 · Centro · Campinas/SP"; campo vazio some. */
export function formatAddress(address: StoreAddress) {
  const street = [[address.street, address.number].filter(Boolean).join(", "), address.complement].filter(Boolean).join(" - ");
  return [street, address.neighborhood, [address.city, address.state].filter(Boolean).join("/")].filter(Boolean).join(" · ");
}

/** "30–45 min" (ou "40 min" se mínimo = máximo); null = a loja não informou. */
export function etaText(eta: { min: number; max: number } | null | undefined) {
  return eta ? (eta.min === eta.max ? `${eta.min} min` : `${eta.min}–${eta.max} min`) : null;
}

/** Uma linha por dia, segunda a domingo, marcando o dia de hoje. */
export function weekRows(hours: HoursDay[], today: number) {
  return WEEK_ORDER.map((day) => {
    const entry = hours[day];
    return { name: WEEKDAYS[day], text: entry ? `${entry.open} – ${entry.close}` : "Fechado", today: day === today };
  });
}

/** null = a loja não cadastrou horário (não mostra nada e não bloqueia). `blocked` = o banco vai recusar o pedido agora. */
export function storeStatus(state: HoursState | null | undefined, acceptWhenClosed: boolean) {
  if (!state?.configured) return null;
  if (state.open) return { open: true, blocked: false, label: `Aberto agora · fecha às ${state.closes}` };
  const when =
    state.opens === undefined || state.days === undefined || state.weekday === undefined
      ? ""
      : ` · abre ${state.days === 0 ? "hoje" : state.days === 1 ? "amanhã" : `${WEEKDAYS[state.weekday]}${state.days === 7 ? " que vem" : ""}`} às ${state.opens}`;
  return { open: false, blocked: !acceptWhenClosed, label: `Fechado${when}` };
}
