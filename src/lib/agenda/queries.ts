import "server-only";

import { createSessionClient } from "@/lib/supabase/server";
import { normalizePhoneBr } from "@/lib/chat/phone-br";
import type { ProfessionalBlock } from "@/lib/agenda/slots";
import { serviceNames, type SavedItem } from "@/lib/agenda/items";
import { endOfDaySaoPaulo, startOfDaySaoPauloFromDateString } from "@/lib/timezone";
import type { Appointment } from "@/types/appointment";

export function dateRangeSaoPaulo(dateValue: string): { from: string; to: string } {
  const parsed = startOfDaySaoPauloFromDateString(dateValue);
  const start = parsed ?? new Date();
  const end = endOfDaySaoPaulo(start);
  return { from: start.toISOString(), to: end.toISOString() };
}

export async function listAppointments(
  companyId: string,
  dateValue: string,
  professionalId?: string
): Promise<Appointment[]> {
  const { from, to } = dateRangeSaoPaulo(dateValue);
  return listAppointmentsBetween(companyId, from, to, professionalId);
}

/** Agendamentos que começam entre dois instantes (ISO, UTC) — usado pela agenda em semanas. */
export async function listAppointmentsBetween(
  companyId: string,
  fromIso: string,
  toIso: string,
  professionalId?: string
): Promise<Appointment[]> {
  const supabase = await createSessionClient();

  let query = supabase
    .from("appointments")
    .select(
      "*, customers(name,phone,whatsapp), services(name), professional_profiles(display_name,color), appointment_items(item_type,service_id,product_id,description,quantity,unit_price,duration_minutes,position,package_credit_id,package_charged)"
    )
    .eq("company_id", companyId)
    .gte("starts_at", fromIso)
    .lte("starts_at", toIso)
    .order("starts_at", { ascending: true })
    .limit(1000);

  if (professionalId) query = query.eq("professional_id", professionalId);

  const { data } = await query;

  return (data ?? []).map((row) => {
    const customer = row.customers as { name: string; phone: string | null; whatsapp: string | null } | null;
    const service = row.services as { name: string } | null;
    const professional = row.professional_profiles as
      | { display_name: string; color: string }
      | null;
    const items = ((row.appointment_items ?? []) as unknown as SavedItem[]).slice().sort((a, b) => a.position - b.position);

    return {
      ...(row as Appointment),
      customer_name: customer?.name ?? null,
      customer_phone: customer?.phone || customer?.whatsapp || null,
      // o campo "WhatsApp" do cadastro vale mais que o "Telefone"; sem ele (ou inválido), usa o telefone
      customer_whatsapp: (normalizePhoneBr(customer?.whatsapp) ?? normalizePhoneBr(customer?.phone))?.e164.slice(1) ?? null,
      items,
      service_name: serviceNames(items, service?.name ?? null),
      professional_name: professional?.display_name ?? null,
      professional_color: professional?.color ?? null,
    };
  });
}

export async function listAgendaProfessionals(companyId: string) {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("professional_profiles")
    .select("id,display_name,color")
    .eq("company_id", companyId)
    .eq("active", true)
    .order("display_name");

  return data ?? [];
}

/** Que serviços cada profissional faz, com duração e preço próprios (o banco limita à empresa de quem consulta). */
export async function listProfessionalServiceLinks() {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("professional_services")
    .select("professional_id,service_id,duration_override_minutes,price_override");

  return data ?? [];
}

/** Os últimos serviços agendados, para aparecerem primeiro no formulário. */
export async function listRecentServiceIds(companyId: string): Promise<string[]> {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("appointments")
    .select("service_id")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(40);

  return [...new Set((data ?? []).map((row) => row.service_id))].slice(0, 4);
}

/** Bloqueios que tocam o período (ISO, UTC). */
export async function listProfessionalBlocks(
  companyId: string,
  fromIso: string,
  toIso: string,
  professionalId?: string
): Promise<ProfessionalBlock[]> {
  const supabase = await createSessionClient();
  let query = supabase
    .from("professional_blocks")
    .select("id,professional_id,starts_at,ends_at,reason, professional_profiles(display_name)")
    .eq("company_id", companyId)
    .lt("starts_at", toIso)
    .gt("ends_at", fromIso)
    .order("starts_at", { ascending: true })
    .limit(500);

  if (professionalId) query = query.eq("professional_id", professionalId);

  const { data } = await query;
  return (data ?? []).map((row) => ({
    id: row.id,
    professional_id: row.professional_id,
    professional_name: (row.professional_profiles as { display_name: string } | null)?.display_name ?? null,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
    reason: row.reason,
  }));
}

/** Produtos ativos, para a comanda (o estoque aparece só como informação; a baixa é ao concluir). */
export async function listAgendaProducts(companyId: string) {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("products")
    .select("id,name,sale_price,stock_quantity,tracks_stock")
    .eq("company_id", companyId)
    .eq("status", "active")
    .order("name")
    .limit(1000);

  return data ?? [];
}

export async function listAgendaServices(companyId: string) {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("services")
    .select("id,name,duration_minutes,sale_price")
    .eq("company_id", companyId)
    .eq("status", "active")
    .order("name");

  return data ?? [];
}
