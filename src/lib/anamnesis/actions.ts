"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/auth/actions";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getAnamnesisTemplate } from "@/lib/anamnesis/queries";
import { answersFromForm, cleanQuestions, type Answer } from "@/lib/anamnesis/model";
import { isUuid } from "@/lib/booking/validate";
import { cleanText } from "@/lib/validations/common";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? cleanText(value).trim() : "");

export async function createAnamnesisAction(customerId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!isUuid(customerId)) return { error: "Cliente inválido." };
  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  const template = await getAnamnesisTemplate(current.company.id);
  if (text(formData.get("stamp")) !== template.stamp) return { error: "As perguntas mudaram. Recarregue a página e preencha de novo." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("create_anamnesis", {
    p_customer_id: customerId,
    p_answers: answersFromForm(template.questions, (name) => text(formData.get(name))) as unknown as never,
    p_authorized: text(formData.get("authorized")) === "on",
    p_minor: text(formData.get("minor")) === "on",
    p_guardian_name: text(formData.get("guardianName")) || undefined,
  });
  if (error) return { error: error.message || "Não foi possível salvar a ficha." };

  revalidatePath(`/app/clientes/${customerId}`);
  return { success: "Ficha salva." };
}

export type OpenedAnamnesis =
  | { error: string }
  | { answers: Answer[]; guardian_name: string | null };

/** Abrir é um ato explícito (botão): o banco registra quem abriu. */
export async function openAnamnesisAction(recordId: string): Promise<OpenedAnamnesis> {
  if (!isUuid(recordId)) return { error: "Ficha inválida." };
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("get_anamnesis", { p_record_id: recordId });
  if (error || !data) return { error: error?.message || "Não foi possível abrir a ficha." };
  const record = data as unknown as { answers: Answer[]; guardian_name: string | null };
  return { answers: record.answers, guardian_name: record.guardian_name };
}

export async function deleteAnamnesisAction(customerId: string): Promise<ActionResult> {
  if (!isUuid(customerId)) return { error: "Cliente inválido." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("delete_customer_anamnesis", { p_customer_id: customerId });
  if (error) return { error: error.message || "Não foi possível apagar as fichas." };
  revalidatePath(`/app/clientes/${customerId}`);
  return { success: "Fichas apagadas." };
}

export async function saveAnamnesisTemplateAction(rows: { label: string; type: string; options: string }[]): Promise<ActionResult> {
  if (!Array.isArray(rows) || rows.length > 100) return { error: "Lista inválida." };
  const cleaned = cleanQuestions(rows.map((r) => ({ label: cleanText(String(r.label ?? "")), type: String(r.type), options: cleanText(String(r.options ?? "")) })));
  if ("error" in cleaned) return cleaned;
  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_anamnesis_template", { p_company_id: current.company.id, p_questions: cleaned.questions as unknown as never });
  if (error) return { error: error.message || "Não foi possível salvar as perguntas." };
  revalidatePath("/app/configuracoes/anamnese");
  return { success: "Perguntas salvas." };
}

export async function setAnamnesisAccessAction(professionalId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  if (!isUuid(professionalId)) return { error: "Profissional inválido." };
  const allowed = text(formData.get("allowed")) === "on";
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_anamnesis_access", { p_professional_id: professionalId, p_allowed: allowed });
  if (error) return { error: error.message || "Não foi possível salvar." };
  revalidatePath(`/app/equipe/${professionalId}`);
  return { success: allowed ? "Acesso liberado." : "Acesso retirado." };
}
