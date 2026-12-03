/**
 * Agendamento online (página pública): conferências puras do que o visitante digita e textos dos erros.
 * O banco confere tudo de novo e é quem decide; aqui é a tradução e a mensagem amigável. Teste unitário em tests/unit.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isBookingSlug = (value: unknown): value is string => typeof value === "string" && value.length >= 6 && value.length <= 60 && SLUG.test(value);
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** AAAA-MM-DD que existe no calendário. */
export function isIsoDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** Soma dias a um AAAA-MM-DD (sem fuso: só calendário). */
export function addDaysIso(day: string, days: number): string {
  return new Date(Date.parse(day + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * WhatsApp do Brasil só com dígitos e o 55 na frente (12 ou 13 dígitos), a mesma regra do banco; null se não valer.
 * Celular (13 dígitos) começa com 9 depois do DDD.
 */
export function normalizeBookingPhone(input: string): string | null {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = "55" + digits;
  if (!/^55[1-9][0-9][0-9]{8,9}$/.test(digits)) return null;
  if (digits.length === 13 && digits[4] !== "9") return null;
  return digits;
}

/** Nome sem quebras de linha e sem espaços repetidos; null se não couber em 2 a 80 letras. */
export function cleanBookingName(input: string): string | null {
  const name = String(input ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 80 ? name : null;
}

/** Tempo mínimo entre abrir a página e enviar o pedido: robô que preenche e envia na hora é descartado. */
export const MIN_FILL_MS = 3000;
export const MAX_FILL_MS = 24 * 60 * 60 * 1000;

export const BOOKING_ERROR_MESSAGES: Record<string, string> = {
  closed: "Este link de agendamento não está disponível agora.",
  invalid: "Confira o nome e o WhatsApp (com DDD).",
  consent: "Marque o aceite para enviar o pedido.",
  slot_unavailable: "Esse horário acabou de ser ocupado. Escolha outro.",
  duplicate: "Você já enviou um pedido para esse horário. Aguarde a resposta da empresa.",
  phone_limit: "Já há pedidos seus aguardando resposta. Aguarde a empresa responder.",
  company_limit: "A empresa recebeu muitos pedidos agora. Tente de novo mais tarde.",
  rate_limit: "Muitos pedidos desta conexão. Tente de novo mais tarde.",
};

export const bookingErrorMessage = (code: unknown): string =>
  BOOKING_ERROR_MESSAGES[String(code)] ?? "Não foi possível enviar o pedido. Tente de novo em instantes.";

export interface BookingTerms {
  price: number;
  duration_minutes: number;
}

/**
 * Preço e duração a mostrar para um serviço: os dos profissionais que podem atender (cada um pode ter valor próprio).
 * `varies*` = há valores diferentes, e o mostrado é o menor ("a partir de").
 */
export function offeredTerms(
  serviceId: string,
  base: BookingTerms,
  professionals: readonly { service_ids: string[]; terms?: Record<string, BookingTerms> }[]
): BookingTerms & { variesPrice: boolean; variesDuration: boolean } {
  const list = professionals.filter((pro) => pro.service_ids.includes(serviceId)).map((pro) => pro.terms?.[serviceId] ?? base);
  const prices = (list.length ? list : [base]).map((t) => Number(t.price));
  const durations = (list.length ? list : [base]).map((t) => Number(t.duration_minutes));
  return {
    price: Math.min(...prices),
    duration_minutes: Math.min(...durations),
    variesPrice: new Set(prices).size > 1,
    variesDuration: new Set(durations).size > 1,
  };
}

/** "(11) 9****-4321": mostra só o fim do número na confirmação. */
export function maskPhone(digits: string): string {
  const local = digits.replace(/^55/, "");
  return local.length >= 4 ? `${local.slice(0, 2)} ****-${local.slice(-4)}` : "";
}
