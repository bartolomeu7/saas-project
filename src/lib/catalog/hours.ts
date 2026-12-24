/**
 * Catálogo público: horário de funcionamento. Tipos e o texto de "aberto agora / fechado" (sem imports: página, formulário e testes usam).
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
