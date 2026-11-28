"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { parseLocalDateTimeSaoPaulo, todayDateSaoPaulo } from "@/lib/timezone";
import { createAppointmentCore, offDayError } from "@/lib/agenda/create-core";
import { repeatStarts } from "@/lib/agenda/repeat";
import { getCurrentCompany } from "@/lib/companies/queries";
import { buildSearchOr } from "@/lib/search/pattern";
import type { ActionResult } from "@/lib/auth/actions";
import type { Database } from "@/types/supabase";
import { cleanText } from "@/lib/validations/common";
import { isMoneyTooLarge, MONEY_TOO_LARGE_MESSAGE, parseMoneyInput } from "@/lib/parse-money";

type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];

/** Texto do formulário sem caracteres de controle/direção invisível e sem espaços nas pontas. */
const textValue = (value: FormDataEntryValue | null) =>
  typeof value === "string" ? cleanText(value).trim() : "";

const MAX_NOTES = 1000;

/** Datas absurdas (ano 1999, daqui a 20 anos) quase sempre são erro de digitação: só de 2 anos atrás a 3 anos à frente. */
function startsAtOutOfRange(startsAtLocal: string): boolean {
  const year = Number(startsAtLocal.slice(0, 4));
  const current = new Date().getFullYear();
  return !Number.isFinite(year) || year < current - 2 || year > current + 3;
}

function parsePositiveInt(value: FormDataEntryValue | null): number | undefined {
  const raw = textValue(value);
  if (!raw) return undefined;
  const number = Number(raw);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

/** Aceita "280", "280,50", "1.280,50" e "280.5" (parseMoneyInput); vazio ou inválido vira undefined. */
function parseMoney(value: FormDataEntryValue | null): number | undefined {
  return parseMoneyInput(textValue(value)) ?? undefined;
}

export async function createAppointmentAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const customerId = textValue(formData.get("customerId")) || undefined;
  const serviceId = textValue(formData.get("serviceId"));
  const professionalId = textValue(formData.get("professionalId")) || undefined;
  const startsAt = textValue(formData.get("startsAt"));
  const duration = parsePositiveInt(formData.get("durationMinutes"));
  const price = parseMoney(formData.get("price"));
  const notes = textValue(formData.get("notes")) || undefined;

  if (!serviceId || !startsAt) {
    return { error: "Informe serviço e horário." };
  }
  if (startsAtOutOfRange(startsAt)) return { error: "Data fora do período permitido (de 2 anos atrás a 3 anos à frente)." };
  if (isMoneyTooLarge(textValue(formData.get("price")))) return { error: MONEY_TOO_LARGE_MESSAGE };
  // Em branco vale o cadastrado; algo digitado e ilegível não pode virar o padrão em silêncio.
  if (textValue(formData.get("price")) && price === undefined) return { error: "Preço inválido." };
  if (textValue(formData.get("durationMinutes")) && (duration === undefined || duration > 1440)) return { error: "Duração inválida (em minutos, até 1440)." };
  if (notes && notes.length > MAX_NOTES) return { error: `Observação: máximo de ${MAX_NOTES} caracteres.` };
  const starts = repeatStarts(startsAt, textValue(formData.get("repeat")), Number(textValue(formData.get("times"))));
  if (!starts) return { error: "Para repetir, escolha de 2 a 12 vezes." };
  if (starts.some(startsAtOutOfRange)) return { error: "A repetição passa do período permitido (até 3 anos à frente)." };

  const supabase = await createSessionClient();
  const failed: { day: string; error: string }[] = [];
  // Um por vez: cada horário passa pelas mesmas conferências (conflito, expediente, bloqueio).
  for (const startsAtLocal of starts) {
    const result = await createAppointmentCore(supabase, { customerId, serviceId, professionalId, startsAtLocal, durationMinutes: duration, price, notes });
    if ("error" in result) failed.push({ day: `${startsAtLocal.slice(8, 10)}/${startsAtLocal.slice(5, 7)}`, error: result.error });
  }
  const created = starts.length - failed.length;
  const reasons = failed.map((item) => `${item.day}: ${item.error}`).join(" ");
  if (!created) return { error: starts.length === 1 ? failed[0]!.error : `Nenhum horário foi criado. ${reasons}` };

  revalidatePath("/app/agenda");
  if (starts.length === 1) return { success: "Agendamento criado." };
  if (!failed.length) return { success: `${created} agendamentos criados.` };
  // "partial": a janela do agendamento não fecha, para a pessoa ler quais dias ficaram de fora.
  return { success: `${created} de ${starts.length} agendamentos criados. Não criados: ${reasons}`, code: "partial" };
}

/** Clientes ativos da empresa por nome ou telefone, para o novo agendamento (a lista inteira não vai para o navegador). */
export async function searchAgendaCustomersAction(term: string): Promise<{ id: string; name: string; phone: string | null }[]> {
  const filter = buildSearchOr(String(term ?? "").slice(0, 80), ["name"], ["phone", "whatsapp"]);
  const current = await getCurrentCompany();
  if (!filter || !current) return [];
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("customers")
    .select("id,name,phone,whatsapp")
    .eq("company_id", current.company.id)
    .eq("status", "active")
    .or(filter)
    .order("name")
    .limit(8);
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, phone: row.phone || row.whatsapp || null }));
}

export async function rescheduleAppointmentAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  const startsAt = textValue(formData.get("startsAt"));

  if (!appointmentId) return { error: "Agendamento inválido." };
  if (!startsAt) return { error: "Informe o novo dia e horário." };
  if (startsAtOutOfRange(startsAt)) return { error: "Data fora do período permitido (de 2 anos atrás a 3 anos à frente)." };
  const startsAtDate = parseLocalDateTimeSaoPaulo(startsAt);
  if (!startsAtDate) return { error: "Horário inválido." };

  const supabase = await createSessionClient();
  const { data: current } = await supabase.from("appointments").select("professional_id").eq("id", appointmentId).maybeSingle();
  const offDay = await offDayError(supabase, (current as { professional_id: string | null } | null)?.professional_id, startsAt);
  if (offDay) return { error: offDay };
  const { error } = await supabase.rpc("reschedule_appointment", {
    p_appointment_id: appointmentId,
    p_starts_at: startsAtDate.toISOString(),
  });

  if (error) return { error: error.message || "Não foi possível reagendar." };

  revalidatePath("/app/agenda");
  return { success: "Agendamento reagendado." };
}

const PAYMENT_METHODS = ["cash", "pix", "debit", "credit", "other"] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * Conclui o atendimento e gera a venda (e o pagamento, se informado) numa única operação no banco
 * (`complete_appointment`: tudo ou nada). Sem forma de pagamento, a venda fica "a receber".
 */
export async function completeAppointmentAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  const rawMethod = textValue(formData.get("method"));
  const amount = parseMoney(formData.get("amount"));

  if (!appointmentId) return { error: "Agendamento inválido." };
  if (isMoneyTooLarge(textValue(formData.get("amount")))) return { error: MONEY_TOO_LARGE_MESSAGE };
  if (rawMethod && !PAYMENT_METHODS.includes(rawMethod as PaymentMethod)) {
    return { error: "Forma de pagamento inválida." };
  }
  const method = (rawMethod || undefined) as PaymentMethod | undefined;
  if (!method && textValue(formData.get("amount"))) {
    return { error: "Informe a forma de pagamento." };
  }
  if (method && textValue(formData.get("amount")) && amount === undefined) {
    return { error: "Valor inválido." };
  }

  const supabase = await createSessionClient();
  // Não gera receita de um serviço que ainda não aconteceu: só conclui até o fim do dia do atendimento.
  const { data: found } = await supabase.from("appointments").select("starts_at").eq("id", appointmentId).maybeSingle();
  const storedStart = (found as { starts_at?: string } | null)?.starts_at;
  if (storedStart && todayDateSaoPaulo(new Date(storedStart)) > todayDateSaoPaulo()) {
    return { error: "Este atendimento é de um dia futuro. Conclua no dia do atendimento (ou reagende)." };
  }
  const { error } = await supabase.rpc("complete_appointment", {
    p_appointment_id: appointmentId,
    p_method: method,
    p_amount: method ? amount : undefined,
  });

  if (error) return { error: error.message || "Não foi possível concluir o atendimento." };

  revalidatePath("/app/agenda");
  revalidatePath("/app/vendas");
  revalidatePath("/app/caixa");
  revalidatePath("/app/financeiro");
  revalidatePath("/app");
  return {
    success: method
      ? "Atendimento concluído e pagamento registrado."
      : "Atendimento concluído. A venda ficou a receber.",
  };
}

export async function setAppointmentStatusAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  const status = textValue(formData.get("status")) as AppointmentStatus;
  const reason = textValue(formData.get("reason")) || undefined;
  if (reason && reason.length > 200) return { error: "Motivo: máximo de 200 caracteres." };

  if (!appointmentId) return { error: "Agendamento inválido." };

  const allowed: AppointmentStatus[] = [
    "scheduled",
    "confirmed",
    "completed",
    "cancelled",
    "no_show",
  ];

  if (!allowed.includes(status)) return { error: "Status inválido." };

  // Concluir sempre passa por complete_appointment: o atendimento nunca fica "concluído" sem a venda ligada a ele.
  if (status === "completed") {
    return completeAppointmentAction({}, formData);
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_appointment_status", {
    p_appointment_id: appointmentId,
    p_status: status,
    p_reason: reason,
  });

  if (error) return { error: error.message || "Não foi possível atualizar o agendamento." };

  revalidatePath("/app/agenda");
  return { success: "Agendamento atualizado." };
}
