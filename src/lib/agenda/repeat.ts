import { addMonthsYmd, expandRecurrence, MAX_OCCURRENCES, type Recurrence } from "../chat/recurrence-pt.ts";

/** Repetição escolhida no formulário da Agenda; as datas são calculadas pela mesma regra do Chat AI. */
const FREQUENCIES: Record<string, Pick<Recurrence, "freq" | "interval">> = {
  weekly: { freq: "weekly", interval: 1 },
  biweekly: { freq: "weekly", interval: 2 },
  monthly: { freq: "monthly", interval: 1 },
};

/**
 * "Escolher datas": o horário principal mais os outros, em ordem. null se faltar a segunda data, passar do máximo,
 * houver horário repetido ou ilegível.
 */
export function pickedStarts(first: string, others: string[]): string[] | null {
  const all = [first, ...others.filter(Boolean)];
  if (all.length < 2 || all.length > MAX_OCCURRENCES) return null;
  if (!all.every((value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value))) return null;
  const unique = new Set(all.map((value) => value.slice(0, 16)));
  return unique.size === all.length ? [...unique].sort() : null;
}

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
  // Mensal: mês sem o dia (31, 30 ou 29) usa o último dia dele, em vez de pular o mês sem avisar.
  const days =
    rule.freq === "monthly"
      ? Array.from({ length: times }, (_, i) => addMonthsYmd(date, i))
      : expandRecurrence(date, { ...rule, limit: { n: times, unit: "vezes" } }).dates;
  return days.map((day) => `${day}T${time}`);
}
