import { expandRecurrence, MAX_OCCURRENCES, type Recurrence } from "../chat/recurrence-pt.ts";

/** Repetição escolhida no formulário da Agenda; as datas são calculadas pela mesma regra do Chat AI. */
const FREQUENCIES: Record<string, Pick<Recurrence, "freq" | "interval">> = {
  weekly: { freq: "weekly", interval: 1 },
  biweekly: { freq: "weekly", interval: 2 },
  monthly: { freq: "monthly", interval: 1 },
};

/**
 * Horários locais ("AAAA-MM-DDTHH:mm") a criar: só o informado quando não repete; null quando o pedido de repetição é
 * inválido. `times` é o total de atendimentos, contando o primeiro.
 */
export function repeatStarts(startsAtLocal: string, repeat: string, times: number): string[] | null {
  if (!repeat) return [startsAtLocal];
  // hasOwn: um valor como "__proto__" vindo do formulário acharia o protótipo e prenderia o cálculo das datas num laço.
  const rule = Object.hasOwn(FREQUENCIES, repeat) ? FREQUENCIES[repeat] : undefined;
  if (!rule ||!Number.isInteger(times) || times < 2 || times > MAX_OCCURRENCES) return null;
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(startsAtLocal);
  if (!match) return null;
  const [, date, time] = match as unknown as [string, string, string];
  return expandRecurrence(date, { ...rule, limit: { n: times, unit: "vezes" } }).dates.map((day) => `${day}T${time}`);
}
