import "server-only";

import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/server";
import { required } from "@/lib/supabase/required";
import { normalizePhoneBr } from "@/lib/chat/phone-br";
import { buildSearchOr } from "@/lib/search/pattern";
import { plateSearchTerm } from "@/lib/customers/plate";
import type { Customer, CustomerStatus, CustomerVehicle } from "@/types/customer";

const DEFAULT_PAGE_SIZE = 20;

export interface ListCustomersParams {
  companyId: string;
  search?: string;
  status?: CustomerStatus | "all";
  page?: number;
  pageSize?: number;
}

export interface ListCustomersResult {
  customers: Customer[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Lista clientes de uma empresa, com busca e filtro de status, já
 * paginada — nunca carrega a tabela inteira de uma vez.
 *
 * companyId sempre deve vir de getCurrentCompany() (server-side), nunca
 * de um parâmetro de URL ou input do usuário.
 */
export async function listCustomers({
  companyId,
  search,
  status = "all",
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
}: ListCustomersParams): Promise<ListCustomersResult> {
  const supabase = await createSessionClient();

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("customers")
    .select("*", { count: "exact" })
    .eq("company_id", companyId);

  if (status !== "all") {
    query = query.eq("status", status);
  }

  // Busca sem acento e tolerante a pontuação (CPF/telefone digitados só com números). Vírgula, parênteses e aspas
  // têm significado especial no filtro .or() do PostgREST: são removidos em buildSearchOr.
  const searchFilter = buildSearchOr(search ?? "", ["name", "email"], ["phone", "whatsapp", "document"]);
  if (searchFilter) {
    // Pedaço de placa também acha o dono do veículo.
    const plate = plateSearchTerm(search ?? "");
    const owners = plate
      ? (await supabase.from("customer_vehicles").select("customer_id").eq("company_id", companyId).like("plate", `%${plate}%`).limit(50)).data
      : null;
    query = query.or(owners?.length ? `${searchFilter},id.in.(${owners.map((v) => v.customer_id).join(",")})` : searchFilter);
  }

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    return { customers: [], total: 0, page, pageSize };
  }

  return {
    customers: (data ?? []) as Customer[],
    total: count ?? 0,
    page,
    pageSize,
  };
}

/** Busca um único cliente, garantindo que pertence à empresa informada. */
export async function getCustomerById(
  companyId: string,
  id: string
): Promise<Customer | null> {
  const supabase = await createSessionClient();

  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as Customer;
}

export interface CustomerStats {
  total: number;
  active: number;
  recent: number;
}

/**
 * Estatísticas simples usadas nos cards do dashboard.
 * Envolvida em `cache()` (memoização por request) porque o dashboard
 * chama essa função a partir de mais de uma seção (card "Clientes
 * cadastrados" e o bloco de estatísticas) — sem isso, seriam duas
 * consultas idênticas ao Supabase na mesma renderização.
 */
export const getCustomerStats = cache(async function getCustomerStats(
  companyId: string
): Promise<CustomerStats> {
  const supabase = await createSessionClient();

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [totalResult, activeResult, recentResult] = await Promise.all([
    supabase
      .from("customers")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId),
    supabase
      .from("customers")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("status", "active"),
    supabase
      .from("customers")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId)
      .gte("created_at", sevenDaysAgo.toISOString()),
  ]);

  return {
    total: totalResult.count ?? 0,
    active: activeResult.count ?? 0,
    recent: recentResult.count ?? 0,
  };
});

/** Últimos clientes cadastrados, para a seção "Clientes recentes" do dashboard. */
export async function getRecentCustomers(
  companyId: string,
  limit = 5
): Promise<Customer[]> {
  const supabase = await createSessionClient();

  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("company_id", companyId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return [];
  }

  return (data ?? []) as Customer[];
}

/** Clientes ativos com data de nascimento, já com o número do WhatsApp. Lê em páginas: o banco devolve até 1000 por vez. */
export async function listCustomerBirthdays(companyId: string) {
  const supabase = await createSessionClient();
  const rows: { id: string; name: string; birth_date: string; phone: string | null; whatsapp: string | null }[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const result = await supabase
      .from("customers")
      .select("id,name,birth_date,phone,whatsapp")
      .eq("company_id", companyId)
      .eq("status", "active")
      .not("birth_date", "is", null)
      .order("id")
      .range(from, from + 999);
    const page = required(result, "listar os aniversariantes");
    for (const row of page) {
      rows.push({
        id: row.id,
        name: row.name,
        birth_date: row.birth_date!,
        phone: row.phone || row.whatsapp || null,
        whatsapp: (normalizePhoneBr(row.whatsapp) ?? normalizePhoneBr(row.phone))?.e164.slice(1) ?? null,
      });
    }
    if (page.length < 1000) break;
  }
  return rows;
}

export async function listCustomerVehicles(companyId: string, customerId: string): Promise<CustomerVehicle[]> {
  const supabase = await createSessionClient();
  const result = await supabase
    .from("customer_vehicles")
    .select("id, plate, model")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .order("created_at");
  return required(result, "carregar os veículos do cliente");
}
