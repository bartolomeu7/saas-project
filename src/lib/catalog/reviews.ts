/**
 * Avaliações do catálogo: textos, limites e o endereço da página de avaliar (sem imports: formulário, painel e testes usam).
 * O banco confere tudo de novo; estes limites existem para o formulário falar a mesma língua que ele.
 */

export const REVIEW_COMMENT_MAX = 300;
export const REVIEW_REPLY_MAX = 300;

export const REVIEW_STATUS = {
  pending: "Aguardando aprovação",
  approved: "Aprovada",
  hidden: "Oculta",
} as const;

export type ReviewStatus = keyof typeof REVIEW_STATUS;

export const REVIEW_ERRORS: Record<string, string> = {
  not_found: "Este link de avaliação não existe.",
  already: "Este pedido já foi avaliado. Obrigado!",
  not_ready: "Este pedido ainda não foi concluído. Volte quando a loja avisar que ele chegou.",
  invalid: "Confira a nota (de 1 a 5 estrelas) e o comentário (até 300 caracteres).",
  consent: "Marque o aceite para enviar a avaliação.",
  rate_limit: "Muitas avaliações em pouco tempo. Aguarde alguns minutos e tente de novo.",
};

export const reviewError = (code: unknown) => REVIEW_ERRORS[String(code)] ?? "Não foi possível enviar a avaliação. Tente de novo em instantes.";

/** Endereço que o lojista manda por WhatsApp (o código é secreto: quem tem o link avalia aquele pedido, uma vez). */
export const reviewUrl = (origin: string, slug: string, token: string) => `${origin}/loja/${slug}/avaliar/${token}`;

export const starsText = (stars: number) => `${stars} ${stars === 1 ? "estrela" : "estrelas"}`;

/** Uma avaliação aprovada como a vitrine devolve: só nome curto, nota, comentário, resposta e dia (AAAA-MM-DD, Brasília). */
export interface ShopReview {
  name: string;
  stars: number;
  comment: string | null;
  reply: string | null;
  date: string;
}

/** Resumo das avaliações aprovadas da loja; a vitrine devolve null quando não há nenhuma. */
export interface ShopReviews {
  avg: number;
  count: number;
  /** Quantas avaliações tem cada nota: posição 0 = 1 estrela ... posição 4 = 5 estrelas. */
  distribution: [number, number, number, number, number];
  /** As 20 mais recentes (count pode ser maior). */
  list: ShopReview[];
}

/** 4.8 -> "4,8" */
export const formatAverage = (avg: number) => avg.toFixed(1).replace(".", ",");

export const reviewsCount = (count: number) => `${count} ${count === 1 ? "avaliação" : "avaliações"}`;

/** "2026-12-24" -> "24/12/2026" */
export const reviewDay = (day: string) => day.split("-").reverse().join("/");

/** Largura da barra de uma nota, em % do total (0 quando não há avaliações). */
export const barPercent = (count: number, total: number) => (total > 0 ? Math.round((count / total) * 100) : 0);

