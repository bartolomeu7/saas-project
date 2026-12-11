/** Placa sem traço nem espaço, em maiúsculas. */
export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** O que a busca de clientes pode ser um pedaço de placa: 3 a 8 letras e números, com ao menos um número. */
export function plateSearchTerm(raw: string): string | null {
  const plate = normalizePlate(raw);
  return plate.length >= 3 && plate.length <= 8 && /\d/.test(plate) ? plate : null;
}
