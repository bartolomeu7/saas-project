"use client";

import { useState, type FormEvent } from "react";
import { useFormState } from "react-dom";
import { completeSaleAction, completeSaleAsCourtesyAction } from "@/lib/sales/actions";
import type { ActionResult } from "@/lib/auth/actions";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Desconto ou quantidade digitados e não salvos eram ignorados em silêncio ao concluir. */
function useBlockUnsaved() {
  const [warning, setWarning] = useState("");
  function onSubmit(event: FormEvent) {
    if (!document.querySelector("[data-unsaved]")) return setWarning("");
    event.preventDefault();
    setWarning("Há desconto ou quantidade sem salvar. Clique em Salvar (ou aperte Enter) antes de concluir.");
  }
  const alert = warning ? (
    <p role="alert" className="text-sm text-destructive">
      {warning}
    </p>
  ) : null;
  return { onSubmit, alert };
}

/**
 * SubmitButton já usa useFormStatus internamente para desabilitar o
 * botão durante o envio — evita duplo clique/duplo envio sem lógica
 * extra. A proteção real contra duplicidade é do banco (complete_sale
 * trava a linha da venda), isto aqui é só UX.
 */
export function CompleteSaleButton({ saleId, noun = "venda" }: { saleId: string; noun?: string }) {
  const action = completeSaleAction.bind(null, saleId);
  const [state, formAction] = useFormState(action, initialState);
  const unsaved = useBlockUnsaved();

  return (
    <form action={formAction} onSubmit={unsaved.onSubmit} className="flex flex-col gap-2">
      <FormMessage state={state} />
      {unsaved.alert}
      <SubmitButton state={state} pendingLabel="Concluindo..." className="w-full sm:w-fit">
        Concluir {noun}
      </SubmitButton>
    </form>
  );
}

/** Dono ou gerente: concluir sem cobrar. Fica recolhido para não ser clicado por engano. */
export function CourtesySaleForm({ saleId }: { saleId: string }) {
  const [state, formAction] = useFormState(completeSaleAsCourtesyAction.bind(null, saleId), initialState);
  const keepInput = useKeepInputOnError(state);
  const unsaved = useBlockUnsaved();

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">Dar como cortesia (sem cobrança)</summary>
      <form action={formAction} onSubmit={unsaved.onSubmit} onReset={keepInput} className="mt-2 grid gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Motivo da cortesia
          <input name="courtesyReason" required minLength={3} maxLength={200} className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground" />
        </label>
        <p className="text-xs text-muted-foreground">O estoque é baixado, nada é cobrado e não gera pontos nem comissão.</p>
        <FormMessage state={state} />
        {unsaved.alert}
        <SubmitButton state={state} pendingLabel="Registrando..." variant="outline" className="w-full sm:w-fit">
          Concluir como cortesia
        </SubmitButton>
      </form>
    </details>
  );
}
