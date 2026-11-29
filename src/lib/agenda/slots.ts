/** Agenda — contas puras da grade: horário tocado e bloqueios de cada dia (horário de São Paulo). */

export interface ProfessionalBlock {
  id: string;
  professional_id: string;
  professional_name: string | null;
  starts_at: string;
  ends_at: string;
  reason: string | null;
}

export interface DayBlock extends ProfessionalBlock {
  startMin: number;
  endMin: number;
}

const SAO_PAULO = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

function localParts(iso: string): { date: string; minutes: number } {
  const [date = "", time = "00:00"] = SAO_PAULO.format(new Date(iso)).split(" ");
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return { date, minutes: hour * 60 + minute };
}

/** Os bloqueios que ocupam aquele dia, recortados em minutos do dia (um bloqueio de vários dias aparece em todos). */
export function blocksOfDay(blocks: readonly ProfessionalBlock[], date: string): DayBlock[] {
  return blocks.flatMap((block) => {
    const start = localParts(block.starts_at);
    const end = localParts(block.ends_at);
    if (date < start.date || date > end.date) return [];
    const startMin = date === start.date ? start.minutes : 0;
    const endMin = date === end.date ? end.minutes : 1440;
    return endMin > startMin ? [{ ...block, startMin, endMin }] : [];
  });
}

/** Altura tocada na coluna → minuto do dia, arredondado para baixo em meia hora. */
export function slotMinutes(offsetPx: number, hourPx: number, firstHour: number): number {
  const raw = firstHour * 60 + (offsetPx / hourPx) * 60;
  return Math.min(1410, Math.max(0, Math.floor(raw / 30) * 30));
}

/** Mesmo horário uma semana depois: sugestão para a próxima data escolhida. */
export function weekAfter(local: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2})/.exec(local);
  if (!match) return "";
  const [, year, month, day, time] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) + 7)).toISOString().slice(0, 10) + time;
}

/** Formato do campo datetime-local. */
export function localDateTime(date: string, minutes: number): string {
  const clamped = Math.min(1439, Math.max(0, minutes));
  return `${date}T${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}
