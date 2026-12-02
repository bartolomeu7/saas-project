"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/auth/actions";
import { isUuid } from "@/lib/booking/validate";
import { cleanText } from "@/lib/validations/common";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? cleanText(value).trim() : "");
const whole = (value: FormDataEntryValue | null) => {
  const raw = text(value);
  return /^\d{1,3}$/.test(raw) ? Number(raw) : null;
};

/** Dono e administrador: liga ou desliga o link e escolhe o que aparece nele. O banco confere o papel e os limites. */
export async function saveBookingSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const minNotice = whole(formData.get("minNoticeHours"));
  const maxDays = whole(formData.get("maxDaysAhead"));
  const step = whole(formData.get("stepMinutes"));
  const notice = text(formData.get("notice"));
  const serviceIds = formData.getAll("serviceIds").map(String).filter(isUuid);
  const professionalIds = formData.getAll("professionalIds").map(String).filter(isUuid);
  if (minNotice === null || maxDays === null || step === null) return { error: "Confira a antecedência, os dias à frente e o intervalo." };
  if (notice.length > 300) return { error: "Aviso: máximo de 300 caracteres." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_booking_settings", {
    p_enabled: text(formData.get("enabled")) === "on",
    p_min_notice_hours: minNotice,
    p_max_days_ahead: maxDays,
    p_step_minutes: step,
    p_notice: notice || null,
    p_service_ids: [...new Set(serviceIds)],
    p_professional_ids: [...new Set(professionalIds)],
  });
  if (error) return { error: error.message || "Não foi possível salvar." };

  revalidatePath("/app/configuracoes/agendamento-online");
  revalidatePath("/app/agenda");
  return { success: "Agendamento online salvo." };
}

/** Aprova o pedido: o banco cria o agendamento (e o cliente, se faltar) conferindo conflito, bloqueio e expediente. */
export async function approveBookingRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = text(formData.get("requestId"));
  if (!isUuid(id)) return { error: "Pedido inválido." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("approve_booking_request", { p_request_id: id });
  if (error) return { error: error.message || "Não foi possível aprovar o pedido." };
  revalidatePath("/app/agenda");
  revalidatePath("/app/agenda/pedidos");
  revalidatePath("/app/clientes");
  return { success: "Pedido aprovado: o horário já está na Agenda." };
}

export async function refuseBookingRequestAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = text(formData.get("requestId"));
  const reason = text(formData.get("reason"));
  if (!isUuid(id)) return { error: "Pedido inválido." };
  if (reason.length > 200) return { error: "Motivo: máximo de 200 caracteres." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("refuse_booking_request", { p_request_id: id, p_reason: reason || undefined });
  if (error) return { error: error.message || "Não foi possível recusar o pedido." };
  revalidatePath("/app/agenda");
  revalidatePath("/app/agenda/pedidos");
  return { success: "Pedido recusado." };
}
