import "server-only";

import { createSessionClient } from "@/lib/supabase/server";

export interface BookingSettings {
  enabled: boolean;
  slug: string;
  min_notice_hours: number;
  max_days_ahead: number;
  step_minutes: number;
  notice: string | null;
  updated_at: string;
}

export async function getBookingSettings(companyId: string): Promise<BookingSettings | null> {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("company_booking_settings")
    .select("enabled,slug,min_notice_hours,max_days_ahead,step_minutes,notice,updated_at")
    .eq("company_id", companyId)
    .maybeSingle();
  return (data as BookingSettings | null) ?? null;
}

/** Serviços e profissionais ativos, com a marca de "aparece no link". */
export async function listBookingOptions(companyId: string) {
  const supabase = await createSessionClient();
  const [services, professionals] = await Promise.all([
    supabase.from("services").select("id,name,online_booking").eq("company_id", companyId).eq("status", "active").order("name").limit(300),
    supabase.from("professional_profiles").select("id,display_name,online_booking").eq("company_id", companyId).eq("active", true).order("display_name").limit(100),
  ]);
  return {
    services: (services.data ?? []).map((row) => ({ id: row.id, name: row.name, online: row.online_booking })),
    professionals: (professionals.data ?? []).map((row) => ({ id: row.id, name: row.display_name, online: row.online_booking })),
  };
}

export interface BookingRequestRow {
  id: string;
  name: string;
  whatsapp: string;
  notes: string | null;
  status: "pending" | "approved" | "refused" | "expired";
  starts_at: string;
  created_at: string;
  any_professional: boolean;
  refusal_reason: string | null;
  appointment_id: string | null;
  service_name: string;
  professional_name: string | null;
}

const PENDING_HOURS = 48;

/** Pedidos aguardando resposta (os que passaram de 48 h já venceram) e os respondidos nos últimos 7 dias. */
export async function listBookingRequests(companyId: string): Promise<{ pending: BookingRequestRow[]; recent: BookingRequestRow[] }> {
  const supabase = await createSessionClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("booking_requests")
    .select("id,name,whatsapp,notes,status,starts_at,created_at,decided_at,any_professional,refusal_reason,appointment_id,services(name),professional_profiles(display_name)")
    .eq("company_id", companyId)
    .or(`status.eq.pending,decided_at.gte.${since}`)
    .order("starts_at", { ascending: true })
    .limit(200);
  type Raw = Omit<BookingRequestRow, "service_name" | "professional_name"> & { services: { name: string } | null; professional_profiles: { display_name: string } | null };
  const limit = Date.now() - PENDING_HOURS * 3_600_000;
  const rows = ((data ?? []) as unknown as Raw[]).map<BookingRequestRow>((row) => ({
    id: row.id,
    name: row.name,
    whatsapp: row.whatsapp,
    notes: row.notes,
    status: row.status,
    starts_at: row.starts_at,
    created_at: row.created_at,
    any_professional: row.any_professional,
    refusal_reason: row.refusal_reason,
    appointment_id: row.appointment_id,
    service_name: row.services?.name ?? "Serviço",
    professional_name: row.professional_profiles?.display_name ?? null,
  }));
  return {
    pending: rows.filter((row) => row.status === "pending" && new Date(row.created_at).getTime() > limit),
    recent: rows.filter((row) => row.status !== "pending").sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
  };
}

/** Para o selo da Agenda: o link está ligado? quantos pedidos esperam resposta? */
export async function getBookingBadge(companyId: string): Promise<{ enabled: boolean; pending: number }> {
  const supabase = await createSessionClient();
  const [settings, pending] = await Promise.all([
    supabase.from("company_booking_settings").select("enabled").eq("company_id", companyId).maybeSingle(),
    supabase
      .from("booking_requests")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("status", "pending")
      .gt("created_at", new Date(Date.now() - PENDING_HOURS * 3_600_000).toISOString()),
  ]);
  return { enabled: Boolean(settings.data?.enabled), pending: pending.count ?? 0 };
}
