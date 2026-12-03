/** Período aceito pela agenda (agendamentos e bloqueios): do começo de dois anos atrás ao fim de três anos à frente. */

export const outOfAgendaPeriod = (year: number, currentYear: number): boolean => !Number.isFinite(year) || year < currentYear - 2 || year > currentYear + 3;

export const agendaPeriodMessage = (currentYear: number): string =>
  `Data fora do período permitido: de 01/01/${currentYear - 2} até 31/12/${currentYear + 3}.`;
