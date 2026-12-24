/**
 * Promoção agendada do produto: conferências e textos puros (sem banco, sem imports pesados), usados pelo cadastro, pela loja, pelo servidor e pelos testes.
 * Quem decide o preço de verdade é o banco (catalog_effective_price); aqui se confere antes, para avisar em português, e se mostra.
 */
// Sem imports: o teste unitário carrega este arquivo direto (por isso o formato de dinheiro é repetido aqui).
const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// shortcut: fuso fixo -03:00 (o Brasil não tem horário de verão desde 2019); se voltar, trocar por conversão com o fuso America/Sao_Paulo.
const OFFSET_HOURS = 3;
const LOCAL_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Instante (ISO, UTC) → valor do campo de data e hora no horário de Brasília ("2026-12-31T23:59"); "" se vazio. */
export function toLocalInput(iso: string | null): string {
  const ms = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(ms) ? "" : new Date(ms - OFFSET_HOURS * 3_600_000).toISOString().slice(0, 16);
}

/** Valor do campo de data e hora (horário de Brasília) → milissegundos; null se vazio, "invalid" se não for uma data e hora que existe. */
function fromLocalInput(value: string): number | null | "invalid" {
  if (!value) return null;
  if (!LOCAL_FORMAT.test(value)) return "invalid";
  const ms = Date.parse(`${value}:00-0${OFFSET_HOURS}:00`);
  // "31/02" vira 3 de março no Date: só vale se voltar igual
  return Number.isNaN(ms) || toLocalInput(new Date(ms).toISOString()) !== value ? "invalid" : ms;
}

export interface PromoFields {
  promo_price: number | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
}

export const NO_PROMO: PromoFields = { promo_price: null, promo_starts_at: null, promo_ends_at: null };

/**
 * O bloco "Promoção" do cadastro. Tudo vazio = sem promoção. O banco confere de novo (preço menor que o de venda, fim depois do início).
 * currentEnds = o fim já gravado: se o campo não mudou, não se exige "no futuro" (senão uma promoção encerrada travaria qualquer outra edição do produto).
 */
export function parsePromo(input: { price: string; from: string; until: string }, salePrice: number, nowMs: number, currentEnds: string | null = null): { value: PromoFields } | { error: string } {
  const priceText = input.price.trim();
  const from = fromLocalInput(input.from.trim());
  const until = fromLocalInput(input.until.trim());
  if (!priceText && from === null && until === null) return { value: NO_PROMO };
  if (!priceText) return { error: "Informe o preço promocional ou apague as datas da promoção." };

  const price = Math.round(Number(priceText.replace(",", ".")) * 100) / 100;
  if (!Number.isFinite(price) || price <= 0) return { error: "Informe um preço promocional maior que zero." };
  if (price >= salePrice) return { error: `O preço promocional precisa ser menor que o preço de venda (${brl(salePrice)}).` };
  if (from === "invalid" || until === "invalid") return { error: "Confira a data e a hora da promoção." };
  const endUntouched = currentEnds !== null && toLocalInput(currentEnds) === input.until.trim();
  if (until !== null && until <= nowMs && !endUntouched) return { error: "O fim da promoção precisa estar no futuro." };
  if (from !== null && until !== null && until <= from) return { error: "O fim da promoção precisa ser depois do início." };

  return {
    value: {
      promo_price: price,
      promo_starts_at: from === null ? null : new Date(from).toISOString(),
      promo_ends_at: until === null ? null : new Date(until).toISOString(),
    },
  };
}

export type PromoState = "none" | "scheduled" | "active" | "ended";

/** Em que pé está a promoção do produto agora (o mesmo critério do banco: começa no início, acaba exatamente no fim). */
export function promoState(product: { sale_price: number; promo_price: number | null; promo_starts_at: string | null; promo_ends_at: string | null }, nowMs: number): PromoState {
  if (product.promo_price === null || !(product.promo_price > 0 && product.promo_price < product.sale_price)) return "none";
  if (product.promo_starts_at && nowMs < Date.parse(product.promo_starts_at)) return "scheduled";
  if (product.promo_ends_at && nowMs >= Date.parse(product.promo_ends_at)) return "ended";
  return "active";
}

/** Como a vitrine entrega o preço de um produto: price = o de agora; list_price (o "de") e promo_ends_ms só existem com a promoção valendo. */
export interface ShopPrice {
  price: number;
  list_price: number | null;
  promo_ends_ms: number | null;
}

/** A promoção ainda vale neste instante? (a página só olha o fim; o início o banco já resolveu quando montou a vitrine) */
export const promoOn = (product: ShopPrice, nowMs: number) => product.list_price !== null && (product.promo_ends_ms === null || nowMs < product.promo_ends_ms);

/** O preço que a página mostra e cobra no carrinho: acabou a promoção com a tela aberta, volta ao normal sozinho. */
export const livePrice = (product: ShopPrice, nowMs: number) => (product.list_price !== null && !promoOn(product, nowMs) ? product.list_price : product.price);

/** "−21%" do selo: quanto o preço promocional tira do normal (arredondado). */
export const discountPercent = (listPrice: number, price: number) => Math.max(1, Math.round((1 - price / listPrice) * 100));

/** "31/12 às 23:59" (horário de Brasília) para "Promoção até ...". */
export function promoEndsLabel(ms: number): string {
  const [date = "", time = ""] = new Date(ms - OFFSET_HOURS * 3_600_000).toISOString().split("T");
  const [, month, day] = date.split("-");
  return `${day}/${month} às ${time.slice(0, 5)}`;
}

const names = (list: string[]) => (list.length <= 3 ? list.join(", ").replace(/, ([^,]*)$/, " e $1") : `${list.slice(0, 3).join(", ")} e mais ${list.length - 3}`);

/** Aviso quando o banco recusa o pedido porque o preço subiu depois que o cliente viu a página (promoção que acabou ou preço que mudou). */
export function priceChangedMessage(ended: string[], changed: string[]): string {
  const tail = "Já atualizamos o carrinho. Confira e, se quiser, finalize de novo.";
  if (!ended.length && !changed.length) return `Os preços mudaram enquanto você escolhia. ${tail}`;
  if (ended.length && !changed.length) {
    return `${ended.length > 1 ? "As promoções" : "A promoção"} de ${names(ended)} ${ended.length > 1 ? "acabaram" : "acabou"} enquanto você escolhia. ${tail} Fique de olho: sempre tem novidade!`;
  }
  if (!ended.length && changed.length) return `O preço de ${names(changed)} mudou enquanto você escolhia. ${tail}`;
  return `A promoção de ${names(ended)} acabou e o preço de ${names(changed)} mudou enquanto você escolhia. ${tail} Fique de olho: sempre tem novidade!`;
}
