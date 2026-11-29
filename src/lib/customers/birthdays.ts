/** Aniversariantes: contas puras em cima de datas "AAAA-MM-DD" (sem fuso: aniversário é um dia do calendário). */

import { messageKind, renderTemplate } from "../messages/templates.ts";

export interface BirthdayRow {
  birth_date: string;
}

export type Upcoming<T extends BirthdayRow> = T & {
  /** 0 = hoje */
  daysUntil: number;
  /** "DD/MM" do aniversário que vem */
  day: string;
  /** idade que completa; null quando o ano cadastrado não faz sentido */
  turning: number | null;
};

const DAY = 86_400_000;

/** O aniversário naquele ano; quem nasceu em 29/02 comemora em 28/02 nos anos comuns. */
function anniversary(year: number, month: number, day: number): number {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Date.UTC(year, month - 1, Math.min(day, lastDay));
}

/** Quem faz aniversário de hoje até `windowDays` dias à frente, o mais próximo primeiro. */
export function upcomingBirthdays<T extends BirthdayRow>(rows: readonly T[], today: string, windowDays = 30): Upcoming<T>[] {
  const [year = 1970, month = 1, day = 1] = today.split("-").map(Number);
  const start = Date.UTC(year, month - 1, day);
  return rows
    .flatMap((row) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(row.birth_date ?? "");
      if (!match) return [];
      const [birthYear, birthMonth, birthDay] = match.slice(1).map(Number) as [number, number, number];
      let nextYear = year;
      let next = anniversary(nextYear, birthMonth, birthDay);
      if (next < start) next = anniversary(++nextYear, birthMonth, birthDay);
      const daysUntil = Math.round((next - start) / DAY);
      if (daysUntil > windowDays) return [];
      const date = new Date(next);
      const turning = nextYear - birthYear;
      return [
        {
          ...row,
          daysUntil,
          day: `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
          turning: turning > 0 && turning < 130 ? turning : null,
        },
      ];
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);
}

export function birthdayLink(whatsapp: string | null, name: string, companyName: string, template?: string): string | null {
  if (!whatsapp) return null;
  const text = renderTemplate(template ?? messageKind("birthday")!.defaultBody, { nome: name.trim().split(/\s+/)[0], empresa: companyName });
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`;
}
