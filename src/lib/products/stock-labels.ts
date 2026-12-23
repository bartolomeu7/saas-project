type SaleWord = { sale: string; g: string };
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Texto das movimentações de estoque em português (o banco guarda os códigos em inglês). Código novo aparece como está. */
export const STOCK_SOURCE_LABELS: Record<string, string> = {
  opening: "Saldo inicial",
  manual: "Ajuste manual",
  sale: "Venda",
  sale_cancellation: "Venda cancelada",
  purchase: "Compra recebida",
  purchase_cancellation: "Recebimento estornado",
};

/** Motivos que o próprio sistema grava em código; texto digitado pela pessoa aparece como está. */
export function stockReasonLabel(reason: string, word?: SaleWord): string {
  if (reason === "sale") return stockSourceLabel("sale", word);
  if (reason === "sale_cancelled") return stockSourceLabel("sale_cancellation", word);
  return reason;
}

export const STOCK_DIRECTION_LABELS: Record<string, string> = {
  in: "Entrada",
  out: "Saída",
  adjustment: "Ajuste",
};

/** `word` é a palavra do ramo (nouns(niche)): "Pedido", "Atendimento cancelado", "Cobrança cancelada". */
export function stockSourceLabel(source: string, word?: SaleWord): string {
  if (word && source === "sale") return cap(word.sale);
  if (word && source === "sale_cancellation") return `${cap(word.sale)} cancelad${word.g}`;
  return STOCK_SOURCE_LABELS[source] ?? source;
}

/** Variação com sinal: entrada "+5", saída "−2"; ajuste mostra o saldo depois menos o antes. */
export function stockMovementDelta(movement: { direction: string; quantity: number; stock_before: number; stock_after: number }): number {
  if (movement.direction === "in") return movement.quantity;
  if (movement.direction === "out") return -movement.quantity;
  return Math.round((movement.stock_after - movement.stock_before) * 1000) / 1000;
}

/** "9.001" do banco se lê nove mil: mostra "9,001" (e nove mil como "9.000"). */
export function formatQuantity(value: number | string): string {
  return Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

export function formatStockDelta(delta: number): string {
  const text = formatQuantity(Math.abs(delta));
  return (delta > 0 ? "+" : delta < 0 ? "−" : "") + text;
}
