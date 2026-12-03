import "server-only";

import { createSessionClient } from "@/lib/supabase/server";
import { DEFAULT_QUESTIONS, type AnamnesisAccess, type Question } from "@/lib/anamnesis/model";

export async function getAnamnesisAccess(companyId: string): Promise<AnamnesisAccess | null> {
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("anamnesis_access", { p_company_id: companyId });
  return (data as AnamnesisAccess | null) ?? null;
}

/** Perguntas da empresa; sem modelo gravado vale o padrão. `stamp` muda quando o modelo é editado. */
export async function getAnamnesisTemplate(companyId: string): Promise<{ questions: Question[]; stamp: string }> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("anamnesis_templates").select("questions, updated_at").eq("company_id", companyId).maybeSingle();
  if (error) throw new Error("Falha ao carregar as perguntas da anamnese.");
  if (!data) return { questions: DEFAULT_QUESTIONS, stamp: "padrao" };
  return { questions: data.questions as unknown as Question[], stamp: data.updated_at };
}

export interface AnamnesisSummary {
  id: string;
  created_at: string;
  filled_by_name: string | null;
  can_open: boolean;
}

/** Só a existência das fichas (sem respostas). */
export async function listAnamnesis(customerId: string): Promise<AnamnesisSummary[]> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("list_anamnesis", { p_customer_id: customerId });
  if (error) throw new Error("Falha ao listar as fichas de anamnese.");
  return (data ?? []) as AnamnesisSummary[];
}
