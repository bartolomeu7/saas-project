/** Atendimento lançado depois do dia: o que a tela oferece. O banco confere o papel e o prazo de novo. */

export const MAX_BACKDATE_DAYS = 60;

/** Quantos dias de calendário `day` está antes de `today` (os dois "AAAA-MM-DD" de São Paulo). */
export function daysBefore(day: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
}

/** "AAAA-MM-DD" → "dd/mm". */
export const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
