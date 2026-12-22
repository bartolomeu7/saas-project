import { todayDateSaoPaulo } from "../timezone.ts";

/** Dias de calendário (fuso de São Paulo) desde que o caixa foi aberto; 0 = aberto hoje. */
export function staleCashDays(openedAt: string, now: Date = new Date()): number {
  const opened = Date.parse(todayDateSaoPaulo(new Date(openedAt)));
  const today = Date.parse(todayDateSaoPaulo(now));
  return Math.max(0, Math.round((today - opened) / 86_400_000));
}

/** "aberto desde 11/12 (há 11 dias)" para o aviso de caixa esquecido. */
export function staleCashText(openedAt: string, now: Date = new Date()): string {
  const days = staleCashDays(openedAt, now);
  const [, month, day] = todayDateSaoPaulo(new Date(openedAt)).split("-");
  return `aberto desde ${day}/${month} (há ${days} ${days === 1 ? "dia" : "dias"})`;
}
