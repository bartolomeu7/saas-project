import "server-only";

import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Catálogo público: o único caminho do visitante até o banco. As funções "public_catalog_*" são fechadas ao visitante
 * direto; só a chave de serviço, que fica neste servidor, executa.
 */

export interface CatalogProduct {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  price: number;
  /** Versão da foto (para o cache do navegador); null = sem foto. */
  photo: number | null;
}

export interface CatalogInfo {
  company: { name: string; city: string | null };
  whatsapp: string | null;
  delivery: { type: "fixed" | "by_neighborhood" | "disabled"; value: number; neighborhoods: { id: string; name: string; fee: number }[] };
  products: CatalogProduct[];
}

/** null = endereço inexistente, catálogo desligado ou empresa sem assinatura (todos iguais para o visitante). */
export const getCatalogInfo = cache(async (slug: string): Promise<CatalogInfo | null> => {
  const { data, error } = await createAdminClient().rpc("public_catalog_info", { p_slug: slug });
  if (error) throw new Error(`Não foi possível carregar o catálogo: ${error.message}`);
  return (data as unknown as CatalogInfo | null) ?? null;
});

export async function getCatalogPhoto(slug: string, productId: string): Promise<{ contentType: string; bytes: Buffer } | null> {
  const { data } = await createAdminClient().rpc("public_catalog_photo", { p_slug: slug, p_product_id: productId });
  const row = Array.isArray(data) ? data[0] : null;
  return row ? { contentType: row.content_type, bytes: Buffer.from(row.data_base64, "base64") } : null;
}
