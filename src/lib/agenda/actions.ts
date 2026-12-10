"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { parseLocalDateTimeSaoPaulo, todayDateSaoPaulo } from "@/lib/timezone";
import { createAppointmentCore, offDayError } from "@/lib/agenda/create-core";
import { pickedStarts, repeatStarts } from "@/lib/agenda/repeat";
import { describeRepeated, findRepeated, type BookedAppointment, type Who } from "@/lib/agenda/repeated";
import { agendaPeriodMessage, outOfAgendaPeriod } from "@/lib/agenda/period";
import { MAX_ITEMS, parseItemRows, type ItemPayload } from "@/lib/agenda/items";
import { getCurrentCompany } from "@/lib/companies/queries";
import { buildSearchOr } from "@/lib/search/pattern";
import type { ActionResult } from "@/lib/auth/actions";
import { flash } from "@/lib/flash";
import type { Database, Json } from "@/types/supabase";
import { cleanText } from "@/lib/validations/common";
import { isMoneyTooLarge, MONEY_TOO_LARGE_MESSAGE, parseMoneyInput } from "@/lib/parse-money";

type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];

/** Texto do formulário sem caracteres de controle/direção invisível e sem espaços nas pontas. */
const textValue = (value: FormDataEntryValue | null) =>
  typeof value === "string" ? cleanText(value).trim() : "";

const MAX_NOTES = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Datas absurdas (ano 1999, daqui a 20 anos) quase sempre são erro de digitação: só de 2 anos atrás a 3 anos à frente. */
function startsAtOutOfRange(startsAtLocal: string): boolean {
  return outOfAgendaPeriod(Number(startsAtLocal.slice(0, 4)), new Date().getFullYear());
}

const periodError = () => agendaPeriodMessage(new Date().getFullYear());

/** R1: o que já existe nos horários que serão criados. Falha na consulta não impede criar: é só um aviso. */
async function repeatedWarning(
  supabase: Awaited<ReturnType<typeof createSessionClient>>,
  starts: string[],
  who: Who,
  typedMinutes: number | undefined
): Promise<string | null> {
  const current = await getCurrentCompany();
  if (!current || !UUID.test(who.serviceId)) return null;
  const professionalId = who.professionalId && UUID.test(who.professionalId) ? who.professionalId : undefined;
  const customerId = who.customerId && UUID.test(who.customerId) ? who.customerId : undefined;
  let minutes = typedMinutes;
  if (!minutes && professionalId) {
    const { data } = await supabase.from("professional_services").select("duration_override_minutes").eq("professional_id", professionalId).eq("service_id", who.serviceId).maybeSingle();
    minutes = data?.duration_override_minutes ?? undefined;
  }
  if (!minutes) {
    const { data } = await supabase.from("services").select("duration_minutes").eq("id", who.serviceId).maybeSingle();
    minutes = data?.duration_minutes ?? undefined;
  }
  // shortcut: a duração dos itens extras da comanda não entra; o começo do horário é o que importa para achar repetido.
  const slots = starts.flatMap((local) => {
    const start = parseLocalDateTimeSaoPaulo(local)?.getTime();
    return start === undefined ? [] : [{ start, end: start + (minutes ?? 30) * 60_000 }];
  });
  if (!slots.length) return null;
  let query = supabase
    .from("appointments")
    .select("starts_at,ends_at,status,service_id,professional_id,customer_id,services(name),customers(name)")
    .eq("company_id", current.company.id)
    .neq("status", "cancelled")
    .lt("starts_at", new Date(Math.max(...slots.map((s) => s.end))).toISOString())
    .gt("ends_at", new Date(Math.min(...slots.map((s) => s.start))).toISOString());
  const mine = [professionalId ? `professional_id.eq.${professionalId}` : "", customerId ? `customer_id.eq.${customerId}` : ""].filter(Boolean);
  query = mine.length ? query.or(mine.join(",")) : query.eq("service_id", who.serviceId);
  const { data, error } = await query.order("starts_at").limit(500);
  if (error) return null;
  const found = findRepeated(slots, { serviceId: who.serviceId, professionalId, customerId }, (data ?? []) as unknown as BookedAppointment[]);
  return found.length ? describeRepeated(found) : null;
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
  if (startsAtOutOfRange(startsAt)) return { error: periodError() };
  if (isMoneyTooLarge(textValue(formData.get("price")))) return { error: MONEY_TOO_LARGE_MESSAGE };
  // Em branco vale o cadastrado; algo digitado e ilegível não pode virar o padrão em silêncio.
  if (textValue(formData.get("price")) && price === undefined) return { error: "Preço inválido." };
  if (textValue(formData.get("durationMinutes")) && (duration === undefined || duration > 1440)) return { error: "Duração inválida (em minutos, até 1440)." };
  if (notes && notes.length > MAX_NOTES) return { error: `Observação: máximo de ${MAX_NOTES} caracteres.` };
  // Itens extras: o primeiro item é o serviço escolhido, com o preço digitado nele.
  const extras = parseItemRows(textValue(formData.get("items")));
  if ("error" in extras) return { error: extras.error };
  if (extras.items.length >= MAX_ITEMS) return { error: `Um atendimento aceita no máximo ${MAX_ITEMS} itens.` };
  // Sessão de pacote: o serviço principal vai com o saldo escolhido (já pago, sem preço); o banco confere cliente, validade e saldo.
  const packageCreditId = textValue(formData.get("packageCreditId")) || undefined;
  if (packageCreditId && !UUID.test(packageCreditId)) return { error: "Pacote inválido." };
  const main: ItemPayload = packageCreditId
    ? { type: "service", id: serviceId, quantity: "1", package_credit_id: packageCreditId }
    : { type: "service", id: serviceId, quantity: "1", ...(price === undefined ? {} : { unit_price: price.toFixed(2) }) };
  const items: ItemPayload[] | undefined = extras.items.length || packageCreditId ? [main, ...extras.items] : undefined;
  const repeat = textValue(formData.get("repeat"));
  const picking = repeat === "dates";
  const starts = picking
    ? pickedStarts(startsAt, formData.getAll("extraStarts").map(textValue))
    : repeatStarts(startsAt, repeat, Number(textValue(formData.get("times"))));
  if (!starts) return { error: picking ? "Escolha de 2 a 12 datas, sem horário repetido." : "Para repetir, escolha de 2 a 12 vezes." };
  if (starts.some(startsAtOutOfRange)) return { error: periodError() };

  const supabase = await createSessionClient();
  // R2: "Criar mesmo assim" vale para exatamente o que foi avisado; mudou horário, cliente ou profissional, avisa de novo.
  const signature = [starts.join(","), professionalId ?? "", customerId ?? "", serviceId].join("|");
  if (textValue(formData.get("confirmRepeated")) !== signature) {
    const warning = await repeatedWarning(supabase, starts, { serviceId, professionalId, customerId }, duration);
    if (warning) return { error: warning, code: `repeated:${signature}` };
  }
  const failed: { day: string; error: string }[] = [];
  // Um por vez: cada horário passa pelas mesmas conferências (conflito, expediente, bloqueio).
  for (const startsAtLocal of starts) {
    const result = await createAppointmentCore(supabase, { customerId, serviceId, professionalId, startsAtLocal, durationMinutes: duration, price, notes, items });
    // nas datas escolhidas pode haver dois horários no mesmo dia
    const day = `${startsAtLocal.slice(8, 10)}/${startsAtLocal.slice(5, 7)}${picking ? ` às ${startsAtLocal.slice(11, 16)}` : ""}`;
    if ("error" in result) failed.push({ day, error: result.error });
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
  if (startsAtOutOfRange(startsAt)) return { error: periodError() };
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

/** Troca a lista de serviços e produtos de um atendimento aberto (o banco confere conflito, itens e papel). */
export async function setAppointmentItemsAction(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  const parsed = parseItemRows(textValue(formData.get("items")));
  const duration = parsePositiveInt(formData.get("durationMinutes"));

  if (!appointmentId) return { error: "Agendamento inválido." };
  if ("error" in parsed) return { error: parsed.error };
  if (!parsed.items.length) return { error: "Inclua pelo menos um serviço." };
  if (textValue(formData.get("durationMinutes")) && (duration === undefined || duration > 1440)) return { error: "Duração inválida (em minutos, até 1440)." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_appointment_items", {
    p_appointment_id: appointmentId,
    p_items: parsed.items as unknown as Json,
    p_duration_minutes: duration,
  });
  if (error) return { error: error.message || "Não foi possível salvar os itens." };

  revalidatePath("/app/agenda");
  return { success: "Itens salvos." };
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
  const packageOnly = textValue(formData.get("packageOnly")) === "1";
  const courtesy = rawMethod === "courtesy";
  const reason = textValue(formData.get("courtesyReason"))?.trim() ?? "";
  // data do atendimento (só vem marcada na tela de dono e gerente, para dias anteriores)
  const atServiceDate = textValue(formData.get("atServiceDate")) === "on";
  const paidToday = atServiceDate && textValue(formData.get("paidWhen")) === "today";

  if (!appointmentId) return { error: "Agendamento inválido." };
  if (courtesy && (reason.length < 3 || reason.length > 200)) return { error: "Informe o motivo da cortesia (de 3 a 200 letras)." };
  if (isMoneyTooLarge(textValue(formData.get("amount")))) return { error: MONEY_TOO_LARGE_MESSAGE };
  if (!courtesy && rawMethod && !PAYMENT_METHODS.includes(rawMethod as PaymentMethod)) {
    return { error: "Forma de pagamento inválida." };
  }
  const method = (courtesy ? undefined : rawMethod || undefined) as PaymentMethod | undefined;
  if (!courtesy && !method && textValue(formData.get("amount"))) {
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
    p_courtesy_reason: courtesy ? reason : undefined,
    p_at_service_date: atServiceDate || undefined,
    p_paid_today: paidToday || undefined,
  });

  if (error) return { error: error.message || "Não foi possível concluir o atendimento." };

  revalidatePath("/app/agenda");
  revalidatePath("/app/vendas");
  revalidatePath("/app/caixa");
  revalidatePath("/app/financeiro");
  revalidatePath("/app/produtos");
  revalidatePath("/app/estoque");
  revalidatePath("/app");
  const dated = atServiceDate ? " Registrado na data do atendimento." : "";
  const success = packageOnly
    ? "Sessão concluída (nada a cobrar)."
    : courtesy
    ? "Atendimento concluído como cortesia (sem cobrança)."
    : method
    ? `Atendimento concluído e pagamento registrado.${dated}`
    : `Atendimento concluído. A venda ficou a receber.${dated}`;
  await flash(success);
  return { success };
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
  // o botão que chamou some com a troca de situação: o aviso vai pelo cookie
  const success = status === "confirmed" ? "Agendamento confirmado." : status === "cancelled" ? "Agendamento cancelado." : status === "no_show" ? "Falta registrada." : "Agendamento atualizado.";
  await flash(success);
  return { success };
}
