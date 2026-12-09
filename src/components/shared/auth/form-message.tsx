"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import type { ActionResult } from "@/lib/auth/actions";

/**
 * Mensagem inline do resultado de uma Server Action + toast (Sonner).
 * Cada novo `state` devolvido pela ação dispara um toast de sucesso ou de
 * erro; o Alert inline permanece junto do formulário para não perder a
 * mensagem de erro caso o toast já tenha sumido.
 */
export function FormMessage({ state }: { state: ActionResult }) {
  // Aviso que o usuário pode confirmar (ex.: "Já existe atendimento neste horário", com o botão "Criar mesmo assim"):
  // não é uma falha, então não aparece como erro vermelho.
  const isWarning = Boolean(state.error && (state.code?.startsWith("repeated:") || state.code === "cash-closed"));

  useEffect(() => {
    // Um resultado novo substitui o que ficou da tentativa anterior: sucesso nunca aparece junto de um erro/aviso antigo.
    if (state.error || state.success) toast.dismiss();
    if (state.error) {
      if (isWarning) toast.warning("Confira antes de criar", { description: state.error });
      else toast.error("Não foi possível concluir", { description: state.error });
    } else if (state.success) {
      toast.success(state.success);
    }
  }, [state, isWarning]);

  // Erro de campo: a mensagem aparece junto do campo (FormField), sem repetir o alerta.
  if (state.error && !state.field) {
    return <Alert variant={isWarning ? "warning" : "destructive"}>{state.error}</Alert>;
  }

  if (state.success) {
    return <Alert variant="success">{state.success}</Alert>;
  }

  return null;
}
