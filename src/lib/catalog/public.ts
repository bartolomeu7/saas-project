import "server-only";

import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BusinessType } from "@/types/company";
import type { HoursDay, HoursState, StoreAddress } from "@/lib/catalog/hours";
import type { ShopReviews } from "@/lib/catalog/reviews";

/**
 * Catálogo público: o único caminho do visitante até o banco. As funções "public_catalog_*" são fechadas ao visitante
 * direto; só a chave de serviço, que fica neste servidor, executa.
 */

export interface CatalogProduct {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  /** O preço de agora (já com a promoção, se ela vale neste instante). */
  price: number;
  /** O preço normal ("de") só com a promoção valendo; senão null. */
  list_price: number | null;
  /** Instante em que a promoção acaba (milissegundos); null = sem promoção ou sem data de fim. */
  promo_ends_ms: number | null;
  /** Um dos 3 mais pedidos dos últimos 30 dias (pelo menos 5 pedidos): ganha o selo "Mais pedido". Calculado pelo banco. */
  best_seller: boolean;
  /** Versão da foto (para o cache do navegador); null = sem foto. */
  photo: number | null;
  category: string | null;
  /** Oferece os adicionais da empresa (granola, bacon...). */
  accepts_addons: boolean;
}

/** Adicional à parte da vitrine: nome e preço de venda, nunca o custo. */
export interface CatalogAddon {
  id: string;
  name: string;
  price: number;
}

export interface CatalogInfo {
  company: { name: string; city: string | null; niche: string | null; business_type: BusinessType; logo: number | null };
  background: string | null;
  /** Estilo escolhido pela loja; null = o do ramo. */
  style: string | null;
  /** Horário da semana (domingo → sábado); null = a loja não cadastrou. */
  hours: HoursDay[] | null;
  /** Calculado pelo banco na hora do pedido da página (Brasília). */
  hours_state: HoursState;
  /** Fechada, a loja ainda recebe o pedido (atende quando abrir). */
  accept_when_closed: boolean;
  /** Valor mínimo dos itens (sem a entrega); 0 = sem mínimo. */
  min_order: number;
  /** Formas de pagamento que a loja aceita (ids de PAYMENT_METHODS). */
  payments: string[];
  /** Tempo estimado em minutos; null = a loja não informou. */
  eta: { min: number; max: number } | null;
  /** Endereço da empresa, só se a loja mandou mostrar. */
  address: StoreAddress | null;
  /** Dia da semana de hoje em Brasília (domingo = 0). */
  today: number;
  whatsapp: string | null;
  delivery: { type: "fixed" | "by_neighborhood" | "disabled"; value: number; neighborhoods: { id: string; name: string; fee: number }[] };
  products: CatalogProduct[];
  addons: CatalogAddon[];
  /** Só avaliações aprovadas; null = a loja ainda não tem nenhuma. */
  reviews: ShopReviews | null;
}

/** null = endereço inexistente, catálogo desligado ou empresa sem assinatura (todos iguais para o visitante). */
export const getCatalogInfo = cache(async (slug: string): Promise<CatalogInfo | null> => {
  const { data, error } = await createAdminClient().rpc("public_catalog_info", { p_slug: slug });
  if (error) throw new Error(`Não foi possível carregar o catálogo: ${error.message}`);
  return (data as unknown as CatalogInfo | null) ?? null;
});

/** O que a página de avaliar mostra. null = endereço ou código inexistente (iguais para o visitante). */
export interface ReviewPageInfo {
  company: string;
  number: number;
  /** open = pode avaliar; not_ready = pedido ainda não concluído; done = já avaliado. */
  state: "open" | "not_ready" | "done";
  stars: number | null;
}

export async function getReviewInfo(slug: string, token: string): Promise<ReviewPageInfo | null> {
  const { data, error } = await createAdminClient().rpc("public_catalog_review_info", { p_slug: slug, p_token: token });
  if (error) throw new Error(`Não foi possível carregar a avaliação: ${error.message}`);
  return (data as unknown as ReviewPageInfo | null) ?? null;
}

type CatalogImage = { contentType: string; bytes: Buffer } | null;
type ImageRow = { content_type: string; data_base64: string };

const toImage = (data: unknown): CatalogImage => {
  const row = Array.isArray(data) ? (data[0] as ImageRow | undefined) : undefined;
  return row ? { contentType: row.content_type, bytes: Buffer.from(row.data_base64, "base64") } : null;
};

export async function getCatalogPhoto(slug: string, productId: string): Promise<CatalogImage> {
  const { data } = await createAdminClient().rpc("public_catalog_photo", { p_slug: slug, p_product_id: productId });
  return toImage(data);
}

export async function getCatalogLogo(slug: string): Promise<CatalogImage> {
  const { data } = await createAdminClient().rpc("public_catalog_logo", { p_slug: slug });
  return toImage(data);
}

/** O endereço muda quando a imagem muda (?v=), por isso pode ficar em cache. */
export function imageResponse(image: CatalogImage): Response {
  if (!image) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "content-type": image.contentType,
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
