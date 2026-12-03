import "server-only";

import { createHmac } from "node:crypto";
import { cache } from "react";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeIp, readIpEnv, resolveAntifraudSecret, resolveClientIp } from "@/lib/security/client-ip";

/**
 * Agendamento online — o único caminho do visitante até o banco. Usa as funções "public_booking_*" (fechadas ao visitante
 * direto: só a chave de serviço, que fica neste servidor, executa). Nada daqui vai para o navegador além do resultado.
 */

/** Hora do servidor em milissegundos (a página a entrega ao formulário para medir o tempo de preenchimento). */
export const serverNowMs = () => Date.now();

export interface PublicBookingInfo {
  company: { name: string; phone: string | null; whatsapp: string | null; city: string | null };
  settings: { step_minutes: number; min_notice_hours: number; max_days_ahead: number; notice: string | null };
  services: { id: string; name: string; duration_minutes: number; price: number }[];
  professionals: { id: string; name: string; service_ids: string[]; terms?: Record<string, { price: number; duration_minutes: number }> }[];
}

export interface PublicSlot {
  starts_at: string;
  time: string;
  professional_id: string;
}

/** Dados da página; null = endereço inexistente, link desligado ou empresa sem assinatura (todos iguais para o visitante). */
export const getPublicBookingInfo = cache(async (slug: string): Promise<PublicBookingInfo | null> => {
  const { data, error } = await createAdminClient().rpc("public_booking_info", { p_slug: slug });
  if (error || !data) return null;
  return data as unknown as PublicBookingInfo;
});

export async function getPublicSlots(slug: string, serviceId: string, professionalId: string | null, day: string): Promise<PublicSlot[]> {
  const { data, error } = await createAdminClient().rpc("public_booking_slots", {
    p_slug: slug,
    p_service_id: serviceId,
    p_professional_id: professionalId,
    p_day: day,
  });
  return error || !Array.isArray(data) ? [] : (data as unknown as PublicSlot[]);
}

/**
 * Identificação da conexão para os limites: HMAC do IP (o IP em si nunca é guardado nem registrado). null = não foi
 * possível identificar (o banco aplica um teto próprio para isso).
 */
export async function connectionHash(): Promise<string | null> {
  try {
    const ip = resolveClientIp(await headers(), readIpEnv());
    const { secret } = resolveAntifraudSecret();
    if (!ip || !secret) return null;
    return createHmac("sha256", secret).update(`booking-ip:v1:${normalizeIp(ip)}`).digest("hex");
  } catch {
    return null;
  }
}

export interface PublicRequestInput {
  slug: string;
  serviceId: string;
  professionalId: string | null;
  startsAt: string;
  name: string;
  whatsapp: string;
  notes: string | null;
  consent: boolean;
}

export async function sendPublicBookingRequest(input: PublicRequestInput): Promise<{ ok: true } | { ok: false; code: string }> {
  const { data, error } = await createAdminClient().rpc("public_booking_request", {
    p_slug: input.slug,
    p_service_id: input.serviceId,
    p_professional_id: input.professionalId,
    p_starts_at: input.startsAt,
    p_name: input.name,
    p_whatsapp: input.whatsapp,
    p_notes: input.notes,
    p_consent: input.consent,
    p_ip_hash: await connectionHash(),
  });
  if (error || !data) return { ok: false, code: "error" };
  const result = data as { ok?: boolean; code?: string };
  return result.ok ? { ok: true } : { ok: false, code: String(result.code ?? "error") };
}
