"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/auth/actions";
import { getCurrentCompany } from "@/lib/companies/queries";
import { hasStrayBraces, MAX_TEMPLATE_LENGTH, messageKind, STRAY_BRACES_MESSAGE, unknownPlaceholders } from "@/lib/messages/templates";
import { canEditCompany } from "@/lib/settings/nav";
import { createSessionClient } from "@/lib/supabase/server";
import { cleanText } from "@/lib/validations/common";

/** Salva (ou volta ao padrão) uma mensagem pronta. O banco confere o papel de novo. */
export async function saveMessageTemplateAction(_prevState: ActionResult, formData: FormData): Promise<ActionResult> {
  const kind = messageKind(String(formData.get("kind") ?? ""));
  if (!kind) return { error: "Tipo de mensagem inválido." };

  const restore = formData.get("restore") === "1";
  // o navegador envia quebras de linha como \r\n: contam como um caractere só
  const typed = cleanText(String(formData.get("body") ?? "")).replace(/\r\n?/g, "\n").trim();
  if (!restore && !typed) return { error: "Escreva a mensagem ou use “Voltar ao padrão”." };
  if (typed.length > MAX_TEMPLATE_LENGTH && !restore) return { error: `A mensagem pode ter no máximo ${MAX_TEMPLATE_LENGTH} caracteres.` };
  const unknown = restore ? [] : unknownPlaceholders(kind.kind, typed);
  if (unknown.length) return { error: `Esta mensagem não preenche: ${unknown.map((name) => `{${name}}`).join(", ")}.` };

  if (!restore && hasStrayBraces(typed)) return { error: STRAY_BRACES_MESSAGE };

  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada." };
  if (!canEditCompany(current.role)) return { error: "Apenas dono ou administrador podem editar as mensagens." };

  // Texto igual ao padrão não é guardado: continua acompanhando o padrão do sistema.
  const body = restore || typed === kind.defaultBody ? "" : typed;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("set_message_template", { p_company_id: current.company.id, p_kind: kind.kind, p_body: body });
  if (error) {
    console.error("[mensagens] falha ao salvar:", error.message);
    return { error: "Não foi possível salvar a mensagem. Tente novamente." };
  }

  revalidatePath("/app/configuracoes/mensagens");
  revalidatePath("/app/agenda");
  revalidatePath("/app/financeiro");
  revalidatePath("/app/clientes/aniversariantes");
  return { success: body ? "Mensagem salva." : "Mensagem voltou ao padrão." };
}
