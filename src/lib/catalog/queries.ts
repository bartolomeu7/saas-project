import "server-only";

import { createSessionClient } from "@/lib/supabase/server";
import { required } from "@/lib/supabase/required";
import type { OrderAddress, OrderStatus } from "@/lib/catalog/order";
import type { ReviewStatus } from "@/lib/catalog/reviews";
import type { HoursDay } from "@/lib/catalog/hours";

export interface CatalogSettings {
  enabled: boolean;
  slug: string;
  whatsapp: string | null;
  delivery_fee_type: "fixed" | "by_neighborhood" | "disabled";
  delivery_fee_value: number;
  background_color: string | null;
  style: string | null;
  hours: HoursDay[] | null;
  accept_when_closed: boolean;
  min_order: number;
  payment_methods: string[];
  eta_min: number | null;
  eta_max: number | null;
  show_address: boolean;
  updated_at: string;
  neighborhoods: { name: string; fee: number }[];
}

export async function getCatalogSettings(companyId: string): Promise<CatalogSettings | null> {
  const supabase = await createSessionClient();
  const [settings, neighborhoods] = await Promise.all([
    supabase.from("catalog_settings").select("enabled,slug,whatsapp,delivery_fee_type,delivery_fee_value,background_color,style,hours,accept_when_closed,min_order,payment_methods,eta_min,eta_max,show_address,updated_at").eq("company_id", companyId).maybeSingle(),
    supabase.from("catalog_delivery_neighborhoods").select("neighborhood,fee").eq("company_id", companyId).order("neighborhood"),
  ]);
  if (settings.error) throw new Error(`Não foi possível carregar o catálogo: ${settings.error.message}`);
  if (!settings.data) return null;
  return {
    ...(settings.data as Omit<CatalogSettings, "neighborhoods">),
    neighborhoods: (neighborhoods.data ?? []).map((row) => ({ name: row.neighborhood, fee: Number(row.fee) })),
  };
}

export interface CatalogOrder {
  id: string;
  number: number;
  customer_name: string;
  customer_phone: string;
  customer_address: OrderAddress;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  status: OrderStatus;
  seen_at: string | null;
  created_at: string;
  /** Código secreto do link de avaliação do pedido. */
  review_token: string;
  catalog_order_items: { id: string; name: string; unit: string; quantity: number; unit_price: number; note: string | null }[];
}

/** Os pedidos mais recentes. ponytail: só os 100 últimos; paginar quando alguém precisar do histórico. */
export async function listCatalogOrders(companyId: string): Promise<CatalogOrder[]> {
  const supabase = await createSessionClient();
  const result = await supabase
    .from("catalog_orders")
    .select("id,number,customer_name,customer_phone,customer_address,subtotal,delivery_fee,total,payment_method,status,seen_at,created_at,review_token,catalog_order_items(id,name,unit,quantity,unit_price,note)")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(100);
  return required(result, "carregar os pedidos do catálogo") as unknown as CatalogOrder[];
}

/** Endereço público da loja (para montar o link de avaliação); null = ainda não configurou o catálogo. */
export async function getCatalogSlug(companyId: string): Promise<string | null> {
  const supabase = await createSessionClient();
  const { data } = await supabase.from("catalog_settings").select("slug").eq("company_id", companyId).maybeSingle();
  return data?.slug ?? null;
}

export interface CatalogReview {
  id: string;
  stars: number;
  comment: string | null;
  author: string;
  status: ReviewStatus;
  reply: string | null;
  created_at: string;
  catalog_orders: { number: number } | null;
}

/** As avaliações mais recentes, com o número do pedido. ponytail: só as 100 últimas; paginar quando alguém precisar do histórico. */
export async function listCatalogReviews(companyId: string): Promise<CatalogReview[]> {
  const supabase = await createSessionClient();
  const result = await supabase
    .from("catalog_reviews")
    .select("id,stars,comment,author,status,reply,created_at,catalog_orders(number)")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(100);
  return required(result, "carregar as avaliações do catálogo") as unknown as CatalogReview[];
}

export async function countPendingReviews(companyId: string): Promise<number> {
  const supabase = await createSessionClient();
  const { count } = await supabase.from("catalog_reviews").select("id", { count: "exact", head: true }).eq("company_id", companyId).eq("status", "pending");
  return count ?? 0;
}
