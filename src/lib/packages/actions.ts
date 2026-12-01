"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { listUsableCredits } from "@/lib/packages/queries";
import { parsePackageItems, type UsableCredit } from "@/lib/packages/parse";
import type { ActionResult } from "@/lib/auth/actions";
import type { Json } from "@/types/supabase";
import { cleanText } from "@/lib/validations/common";
import { isMoneyTooLarge, MONEY_TOO_LARGE_MESSAGE, parseMoneyInput } from "@/lib/parse-money";

const textValue = (value: FormDataEntryValue | null) => (typeof value === "string" ? cleanText(value).trim() : "");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYMENT_METHODS = ["cash", "pix", "debit", "credit", "other"] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Dono e administrador criam e editam os modelos; o banco confere o papel. */
export async function saveServicePackageAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = textValue(formData.get("id"));
  const name = textValue(formData.get("name"));
  const rawPrice = textValue(formData.get("price"));
  const price = parseMoneyInput(rawPrice);
  const rawDays = textValue(formData.get("validityDays"));
  const parsed = parsePackageItems(textValue(formData.get("items")));

  if (id && !UUID.test(id)) return { error: "Pacote inválido." };
  if (!name || name.length > 120) return { error: "Informe o nome do pacote (até 120 letras)." };
  if (isMoneyTooLarge(rawPrice)) return { error: MONEY_TOO_LARGE_MESSAGE };
  if (price === null || price < 0) return { error: "Informe o preço do pacote." };
  if (rawDays && !/^\d{1,4}$/.test(rawDays)) return { error: "Validade: de 1 a 3650 dias, ou em branco." };
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_service_package", {
    p_id: id || null,
    p_name: name,
    p_price: price,
    p_validity_days: rawDays ? Number(rawDays) : null,
    p_items: parsed.items as unknown as Json,
    p_status: textValue(formData.get("status")) === "inactive" ? "inactive" : "active",
  });
  if (error) return { error: error.message || "Não foi possível salvar o pacote." };

  revalidatePath("/app/servicos/pacotes");
  return { success: id ? "Pacote atualizado." : "Pacote criado." };
}

/** A venda do pacote é uma venda comum: com forma de pagamento já fica paga, sem ela fica a receber. */
export async function sellCustomerPackageAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const customerId = textValue(formData.get("customerId"));
  const packageId = textValue(formData.get("packageId"));
  const rawPrice = textValue(formData.get("price"));
  const rawMethod = textValue(formData.get("method"));
  const rawAmount = textValue(formData.get("amount"));

  if (!UUID.test(customerId)) return { error: "Cliente inválido." };
  if (!UUID.test(packageId)) return { error: "Escolha o pacote." };
  if (isMoneyTooLarge(rawPrice) || isMoneyTooLarge(rawAmount)) return { error: MONEY_TOO_LARGE_MESSAGE };
  const price = rawPrice ? parseMoneyInput(rawPrice) : undefined;
  if (price === null || (price !== undefined && price < 0)) return { error: "Preço inválido." };
  if (rawMethod && !PAYMENT_METHODS.includes(rawMethod as PaymentMethod)) return { error: "Forma de pagamento inválida." };
  if (!rawMethod && rawAmount) return { error: "Informe a forma de pagamento." };
  const amount = rawMethod && rawAmount ? parseMoneyInput(rawAmount) : undefined;
  if (amount === null) return { error: "Valor recebido inválido." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("sell_customer_package", {
    p_customer_id: customerId,
    p_package_id: packageId,
    p_price: price,
    p_method: (rawMethod || undefined) as PaymentMethod | undefined,
    p_amount: amount,
  });
  if (error) return { error: error.message || "Não foi possível vender o pacote." };

  revalidatePath(`/app/clientes/${customerId}`);
  for (const path of ["/app/vendas", "/app/caixa", "/app/financeiro", "/app"]) revalidatePath(path);
  return { success: rawMethod ? "Pacote vendido e pagamento registrado." : "Pacote vendido. A venda ficou a receber." };
}

export async function extendCustomerPackageAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = textValue(formData.get("packageId"));
  const date = textValue(formData.get("expiresOn"));
  if (!UUID.test(id)) return { error: "Pacote inválido." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Informe a nova validade." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("extend_customer_package", { p_customer_package_id: id, p_expires_on: date });
  if (error) return { error: error.message || "Não foi possível prorrogar." };

  revalidatePath("/app/clientes/[id]", "page");
  return { success: "Validade atualizada." };
}

export async function closeCustomerPackageAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const id = textValue(formData.get("packageId"));
  const reason = textValue(formData.get("reason"));
  if (!UUID.test(id)) return { error: "Pacote inválido." };
  if (reason.length > 300) return { error: "Motivo: máximo de 300 caracteres." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("close_customer_package", { p_customer_package_id: id, p_reason: reason || undefined });
  if (error) return { error: error.message || "Não foi possível encerrar." };

  revalidatePath("/app/clientes/[id]", "page");
  return { success: "Pacote encerrado." };
}

/** Saldos que o cliente pode usar no novo agendamento (lidos no navegador, quando a pessoa escolhe o cliente). */
export async function listCustomerCreditsAction(customerId: string): Promise<UsableCredit[]> {
  const current = await getCurrentCompany();
  if (!current || !UUID.test(String(customerId ?? ""))) return [];
  return listUsableCredits(current.company.id, customerId);
}

/** Falta do cliente: por padrão a sessão não é descontada; quem atende pode escolher descontar (ou voltar atrás). */
export async function chargePackageSessionAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  const charge = textValue(formData.get("charge")) === "1";
  if (!UUID.test(appointmentId)) return { error: "Agendamento inválido." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("charge_package_session", { p_appointment_id: appointmentId, p_charge: charge });
  if (error) return { error: error.message || "Não foi possível atualizar a sessão." };

  revalidatePath("/app/agenda");
  return { success: charge ? "Sessão descontada do pacote." : "Sessão devolvida ao pacote." };
}

/** Dono e administrador: o atendimento concluído só com sessão volta a agendado e a sessão volta a ser reservada. */
export async function reopenPackageSessionAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const appointmentId = textValue(formData.get("appointmentId"));
  if (!UUID.test(appointmentId)) return { error: "Agendamento inválido." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("reopen_package_session", { p_appointment_id: appointmentId });
  if (error) return { error: error.message || "Não foi possível estornar a sessão." };

  revalidatePath("/app/agenda");
  return { success: "Sessão estornada: o atendimento voltou a agendado." };
}
