import "server-only";

import { cache } from "react";
import { createSessionClient } from "@/lib/supabase/server";
import type { MessageKind, MessageTemplates } from "@/lib/messages/templates";

/**
 * Textos personalizados da empresa. Se a leitura falhar, os botões usam o texto padrão (a Agenda e as cobranças não
 * podem cair por causa disso); a falha fica no registro. A tela de edição usa `strict` para nunca mostrar o padrão como
 * se fosse o texto salvo.
 */
export const getMessageTemplates = cache(async function getMessageTemplates(companyId: string, strict = false): Promise<MessageTemplates> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("company_message_templates").select("kind,body").eq("company_id", companyId);
  if (error) {
    console.error("[mensagens] falha ao ler:", error.message);
    if (strict) throw new Error("Não foi possível carregar as mensagens.");
    return {};
  }
  return Object.fromEntries(data.map((row) => [row.kind as MessageKind, row.body]));
});
