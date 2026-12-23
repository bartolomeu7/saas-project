import "server-only";

import { cache } from "react";
import { buildDailySeries, type DailyPoint } from "@/lib/sales/daily-series";
import { createSessionClient } from "@/lib/supabase/server";
import { buildSearchOr } from "@/lib/search/pattern";
import { saleCodeFilter } from "@/lib/sales/code";
import {
  startOfDaySaoPaulo,
  endOfDaySaoPaulo,
  customRangeSaoPaulo,
  startOfMonthSaoPaulo,
  startOfYearSaoPaulo,
} from "@/lib/timezone";
import type {
  Sale,
  SaleDetail,
  SaleItem,
  SalePayment,
  SalePaymentStatus,
  SaleStatus,
  SaleWithCustomer,
  ProductPick,
  AddonPick,
  ServicePick,
  CustomerPick,
} from "@/types/sale";

const DEFAULT_PAGE_SIZE = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface SaleRow extends Sale {
  customers: { name: string } | null;
}

function mapRow(row: SaleRow): SaleWithCustomer {
  const { customers, ...rest } = row;
  return { ...rest, customer_name: customers?.name ?? null, user_name: null };
}

/** Preenche item_count (linhas de cada venda) para um lote. */
async function attachItemCounts(supabase: Awaited<ReturnType<typeof createSessionClient>>, sales: SaleWithCustomer[]): Promise<void> {
  if (!sales.length) return;
  const { data } = await supabase.from("sale_items").select("sale_id").in("sale_id", sales.map((sale) => sale.id));
  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[row.sale_id] = (counts[row.sale_id] ?? 0) + 1;
  for (const sale of sales) sale.item_count = counts[sale.id] ?? 0;
}

/** Preenche user_name (profiles.full_name) para um lote de vendas — sales.user_id não tem FK para profiles, então é um segundo lote de busca, igual ao item_count. */
async function attachResponsibleNames(
  supabase: Awaited<ReturnType<typeof createSessionClient>>,
  sales: SaleWithCustomer[]
): Promise<void> {
  if (sales.length === 0) return;

  const userIds = Array.from(new Set(sales.map((s) => s.user_id)));
  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, full_name")
    .in("user_id", userIds);

  const names: Record<string, string | null> = {};
  for (const profile of profiles ?? []) {
    names[profile.user_id] = profile.full_name;
  }
  for (const sale of sales) {
    sale.user_name = names[sale.user_id] ?? null;
  }
}

export type SalePeriod = "today" | "7d" | "30d" | "month" | "year" | "custom" | "all";

/** Resolve um preset de período em um intervalo [from, to] ISO. */
export function resolveSalePeriodRange(
  period: SalePeriod,
  from?: string,
  to?: string
): { from: string | null; to: string | null } {
  if (period === "all") {
    return { from: null, to: null };
  }
  if (period === "custom") {
    return customRangeSaoPaulo(from, to);
  }

  const now = new Date();
  const end = endOfDaySaoPaulo(now);
  let start: Date;

  switch (period) {
    case "today":
      start = startOfDaySaoPaulo(now);
      break;
    case "7d":
      start = startOfDaySaoPaulo(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
      break;
    case "30d":
      start = startOfDaySaoPaulo(new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000));
      break;
    case "month":
      start = startOfMonthSaoPaulo(0, now);
      break;
    case "year":
      start = startOfYearSaoPaulo(now);
      break;
  }

  return { from: start.toISOString(), to: end.toISOString() };
}

/**
 * Faturamento por dia das vendas CONCLUÍDAS do intervalo (mesmo filtro dos relatórios: status completed, por
 * completed_at). Só leitura; dias sem venda entram com valor 0.
 */
export const getSalesRevenueByDay = cache(async function getSalesRevenueByDay(
  companyId: string,
  from: string,
  to: string
): Promise<DailyPoint[]> {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("sales")
    .select("completed_at, total_amount")
    .eq("company_id", companyId)
    .eq("status", "completed")
    .gte("completed_at", from)
    .lte("completed_at", to)
    .order("completed_at", { ascending: true });
  return buildDailySeries(data ?? [], from, to);
});

export interface ListSalesParams {
  companyId: string;
  search?: string;
  /** "open" = tudo menos as canceladas. */
  status?: SaleStatus | "all" | "open";
  paymentStatus?: SalePaymentStatus | "all";
  from?: string | null;
  to?: string | null;
  /** Data usada no filtro de período: abertura (padrão) ou conclusão, como nos Relatórios. */
  dateField?: "sold_at" | "completed_at";
  page?: number;
  pageSize?: number;
}

export interface ListSalesResult {
  sales: SaleWithCustomer[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Lista vendas de uma empresa, com busca (por cliente ou id exato),
 * filtros de status/pagamento/período e paginação real.
 */
export async function listSales(params: ListSalesParams): Promise<ListSalesResult> {
  const {
    companyId,
    search,
    status = "all",
    paymentStatus = "all",
    from,
    to,
    dateField = "sold_at",
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
  } = params;

  const supabase = await createSessionClient();

  let query = supabase
    .from("sales")
    .select("*, customers(name)", { count: "exact" })
    .eq("company_id", companyId);

  if (status === "open") {
    query = query.neq("status", "cancelled");
  } else if (status !== "all") {
    query = query.eq("status", status);
  }
  if (paymentStatus !== "all") {
    query = query.eq("payment_status", paymentStatus);
    // venda cancelada não é "a receber" nem "paga"
    if (status === "all") query = query.neq("status", "cancelled");
  }
  if (from) {
    query = query.gte(dateField, from);
  }
  if (to) {
    query = query.lte(dateField, to);
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    const orParts: string[] = [];

    if (UUID_RE.test(trimmedSearch)) {
      orParts.push(`id.eq.${trimmedSearch}`);
    }
    const byCode = saleCodeFilter(trimmedSearch);
    if (byCode) orParts.push(byCode);

    const customerFilter = buildSearchOr(trimmedSearch, ["name"]);
    if (customerFilter) {
      const { data: matchedCustomers } = await supabase
        .from("customers")
        .select("id")
        .eq("company_id", companyId)
        .or(customerFilter);

      const ids = (matchedCustomers ?? []).map((c) => c.id);
      if (ids.length > 0) {
        orParts.push(`customer_id.in.(${ids.join(",")})`);
      }
    }

    if (orParts.length > 0) {
      query = query.or(orParts.join(","));
    } else {
      // Nenhum cliente/ID bateu com o termo — força resultado vazio em
      // vez de ignorar o filtro de busca.
      query = query.eq("id", "00000000-0000-0000-0000-000000000000");
    }
  }

  const from_ = (page - 1) * pageSize;
  const to_ = from_ + pageSize - 1;

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from_, to_);

  if (error) {
    return { sales: [], total: 0, page, pageSize };
  }

  const sales = ((data ?? []) as SaleRow[]).map(mapRow);
  await attachItemCounts(supabase, sales);
  await attachResponsibleNames(supabase, sales);

  return { sales, total: count ?? 0, page, pageSize };
}

/** Busca uma venda completa (itens + pagamentos), garantindo que pertence à empresa informada. */
export async function getSaleById(companyId: string, id: string): Promise<SaleDetail | null> {
  const supabase = await createSessionClient();

  const { data, error } = await supabase
    .from("sales")
    .select("*, customers(name)")
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const [{ data: items }, { data: payments }] = await Promise.all([
    supabase
      .from("sale_items")
      .select("*")
      .eq("sale_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("sale_payments")
      .select("*")
      .eq("sale_id", id)
      .order("created_at", { ascending: true }),
  ]);

  const sale = mapRow(data as SaleRow);
  await attachResponsibleNames(supabase, [sale]);

  return {
    ...sale,
    items: (items ?? []) as SaleItem[],
    payments: (payments ?? []) as SalePayment[],
  };
}

export interface SaleStats {
  totalInPeriod: number;
  revenue: number;
  averageTicket: number | null;
  completedCount: number;
  cancelledCount: number;
}

/**
 * Estatísticas para o dashboard e a listagem — sempre a partir de
 * vendas reais, nunca inventadas. Faturamento e ticket médio só
 * consideram vendas `completed` (nunca draft/cancelled), calculados
 * por `completed_at` dentro do período. `totalInPeriod` conta toda
 * venda iniciada no período (`sold_at`), qualquer status.
 */
export const getSaleStats = cache(async function getSaleStats(
  companyId: string,
  from: string | null,
  to: string | null
): Promise<SaleStats> {
  const supabase = await createSessionClient();

  let totalQuery = supabase
    .from("sales")
    .select("*", { count: "exact", head: true })
    .eq("company_id", companyId);
  let completedQuery = supabase
    .from("sales")
    .select("total_amount")
    .eq("company_id", companyId)
    .eq("status", "completed");
  let cancelledQuery = supabase
    .from("sales")
    .select("*", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("status", "cancelled");

  if (from) {
    totalQuery = totalQuery.gte("sold_at", from);
    completedQuery = completedQuery.gte("completed_at", from);
    cancelledQuery = cancelledQuery.gte("cancelled_at", from);
  }
  if (to) {
    totalQuery = totalQuery.lte("sold_at", to);
    completedQuery = completedQuery.lte("completed_at", to);
    cancelledQuery = cancelledQuery.lte("cancelled_at", to);
  }

  const [totalResult, completedResult, cancelledResult] = await Promise.all([
    totalQuery,
    completedQuery,
    cancelledQuery,
  ]);

  const completedRows = completedResult.data ?? [];
  const revenue = completedRows.reduce((sum, row) => sum + Number(row.total_amount), 0);
  const completedCount = completedRows.length;

  return {
    totalInPeriod: totalResult.count ?? 0,
    revenue,
    averageTicket: completedCount > 0 ? revenue / completedCount : null,
    completedCount,
    cancelledCount: cancelledResult.count ?? 0,
  };
});

/** Últimas vendas de um cliente específico, para a aba "Compras" do perfil do cliente. */
export async function listSalesByCustomer(
  companyId: string,
  customerId: string,
  limit = 20
): Promise<SaleWithCustomer[]> {
  const supabase = await createSessionClient();

  const { data, error } = await supabase
    .from("sales")
    .select("*, customers(name)")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return [];

  const sales = ((data ?? []) as SaleRow[]).map(mapRow);
  await attachItemCounts(supabase, sales);
  await attachResponsibleNames(supabase, sales);
  return sales;
}

export interface CustomerSalesStats {
  totalSpent: number;
  purchaseCount: number;
  averageTicket: number | null;
  lastPurchaseAt: string | null;
  estimatedMargin: number;
}

/**
 * Estatísticas de vendas de um cliente específico — só considera vendas
 * `completed` (nunca draft/cancelled), mesmo critério do dashboard geral.
 * Usada no perfil do cliente e no ranking.
 */
export const getCustomerSalesStats = cache(async function getCustomerSalesStats(
  companyId: string,
  customerId: string
): Promise<CustomerSalesStats> {
  const supabase = await createSessionClient();

  const { data } = await supabase
    .from("sales")
    .select("total_amount, estimated_margin, completed_at")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .eq("status", "completed")
    .order("completed_at", { ascending: false });

  const rows = data ?? [];
  const totalSpent = rows.reduce((sum, row) => sum + Number(row.total_amount), 0);
  const estimatedMargin = rows.reduce((sum, row) => sum + Number(row.estimated_margin), 0);

  return {
    totalSpent,
    purchaseCount: rows.length,
    averageTicket: rows.length > 0 ? totalSpent / rows.length : null,
    lastPurchaseAt: rows[0]?.completed_at ?? null,
    estimatedMargin,
  };
});

export interface CustomerTopProduct {
  productId: string;
  description: string;
  totalQuantity: number;
  totalSpent: number;
}

/**
 * Produtos mais comprados por um cliente específico, a partir dos itens
 * reais das vendas concluídas (nunca draft/cancelled). Só produtos (não
 * serviços) — mesma distinção de item_type usada no resto do módulo.
 */
export const getCustomerTopProducts = cache(async function getCustomerTopProducts(
  companyId: string,
  customerId: string,
  limit = 5
): Promise<CustomerTopProduct[]> {
  const supabase = await createSessionClient();

  // Duas consultas simples (venda→itens) em vez de um filtro aninhado via
  // dot-notation do PostgREST — mesmo padrão de simplicidade já usado no
  // resto do módulo de vendas.
  const { data: completedSales } = await supabase
    .from("sales")
    .select("id")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .eq("status", "completed");

  const saleIds = (completedSales ?? []).map((sale) => sale.id);
  if (saleIds.length === 0) return [];

  const { data } = await supabase
    .from("sale_items")
    .select("product_id, description, quantity, total_amount")
    .eq("company_id", companyId)
    .eq("item_type", "product")
    .not("product_id", "is", null)
    .in("sale_id", saleIds);

  const rows = (data ?? []) as Array<{
    product_id: string;
    description: string;
    quantity: number;
    total_amount: number;
  }>;

  const byProduct = new Map<string, CustomerTopProduct>();
  for (const row of rows) {
    const existing = byProduct.get(row.product_id) ?? {
      productId: row.product_id,
      description: row.description,
      totalQuantity: 0,
      totalSpent: 0,
    };
    existing.totalQuantity += Number(row.quantity);
    existing.totalSpent += Number(row.total_amount);
    byProduct.set(row.product_id, existing);
  }

  return Array.from(byProduct.values())
    .sort((a, b) => b.totalQuantity - a.totalQuantity)
    .slice(0, limit);
});

const PRODUCT_SEARCH_LIMIT = 15;
const SERVICE_SEARCH_LIMIT = 15;
const CUSTOMER_SEARCH_LIMIT = 10;

/** Busca leve de produtos ativos para adicionar a uma venda — nunca carrega o catálogo inteiro. */
export async function searchProductsForSale(
  companyId: string,
  search: string
): Promise<ProductPick[]> {
  const supabase = await createSessionClient();
  const trimmed = search.trim();
  if (!trimmed) return [];

  const searchFilter = buildSearchOr(trimmed, ["name", "sku", "barcode"]);
  if (!searchFilter) return [];

  const { data, error } = await supabase
    .from("products")
    // O custo NÃO é enviado ao navegador: funcionário não vê custo/margem (o servidor lê o custo por conta própria ao incluir o item).
    .select("id, name, sku, barcode, sale_price, stock_quantity, tracks_stock, unit, accepts_addons")
    .eq("company_id", companyId)
    .eq("status", "active")
    .gt("sale_price", 0) // sem preço de venda é insumo/material: não aparece para vender por R$ 0,00
    .or(searchFilter)
    .order("name", { ascending: true })
    .limit(PRODUCT_SEARCH_LIMIT);

  if (error) return [];
  return (data ?? []) as ProductPick[];
}

/** Adicionais ativos da empresa, para escolher ao vender um produto que aceita adicionais. */
export async function listAddonsForSale(companyId: string): Promise<AddonPick[]> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, sale_price")
    .eq("company_id", companyId)
    .eq("is_addon", true)
    .eq("tracks_stock", false)
    .eq("status", "active")
    .order("name", { ascending: true })
    .limit(60); // shortcut: 60 adicionais cabem na tela; paginar só se alguém passar disso
  if (error) return [];
  return (data ?? []) as AddonPick[];
}

/** Busca leve de serviços ativos para adicionar a uma venda. */
export async function searchServicesForSale(
  companyId: string,
  search: string
): Promise<ServicePick[]> {
  const supabase = await createSessionClient();
  const trimmed = search.trim();
  if (!trimmed) return [];

  const searchFilter = buildSearchOr(trimmed, ["name"]);
  if (!searchFilter) return [];

  const { data, error } = await supabase
    .from("services")
    .select("id, name, sale_price, duration_minutes, service_categories(name)")
    .eq("company_id", companyId)
    .eq("status", "active")
    .or(searchFilter)
    .order("name", { ascending: true })
    .limit(SERVICE_SEARCH_LIMIT);

  if (error) return [];
  return ((data ?? []) as unknown as Array<ServicePick & { service_categories: { name: string } | null }>).map(
    (row) => ({
      id: row.id,
      name: row.name,
      category_name: row.service_categories?.name ?? null,
      sale_price: row.sale_price,
      duration_minutes: row.duration_minutes,
    })
  );
}

/** Busca leve de clientes ativos para vincular a uma venda. */
export async function searchCustomersForSale(
  companyId: string,
  search: string
): Promise<CustomerPick[]> {
  const supabase = await createSessionClient();
  const trimmed = search.trim();
  if (!trimmed) return [];

  const searchFilter = buildSearchOr(trimmed, ["name", "email"], ["phone", "whatsapp", "document"]);
  if (!searchFilter) return [];

  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, email")
    .eq("company_id", companyId)
    .eq("status", "active")
    .or(searchFilter)
    .order("name", { ascending: true })
    .limit(CUSTOMER_SEARCH_LIMIT);

  if (error) return [];
  return (data ?? []) as CustomerPick[];
}
