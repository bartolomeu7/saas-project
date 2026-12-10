/**
 * A lista mostra a venda pelo código curto (#8610FAE1 = os 8 primeiros caracteres do id). O banco não faz
 * "começa com" em uuid, então a busca vira um intervalo de ids.
 */
export function saleCodeFilter(search: string): string | null {
  const code = /^#?([0-9a-f]{8})$/i.exec(search.trim())?.[1]?.toLowerCase();
  return code ? `and(id.gte.${code}-0000-0000-0000-000000000000,id.lte.${code}-ffff-ffff-ffff-ffffffffffff)` : null;
}
