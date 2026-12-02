"use client";

import { useRef } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { approveBookingRequestAction, refuseBookingRequestAction } from "@/lib/booking/staff-actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Aprovar (cria o agendamento) ou recusar (com motivo opcional) um pedido que espera resposta. */
export function BookingRequestActions({ requestId }: { requestId: string }) {
  const [approveState, approveAction] = useFormState(approveBookingRequestAction, initialState);
  const [refuseState, refuseAction] = useFormState(refuseBookingRequestAction, initialState);
  const keepInput = useKeepInputOnError(refuseState);
  const refuseRef = useRef<HTMLFormElement>(null);
  const refuseFormId = `recusar-${requestId}`;

  return (
    <div className="flex flex-wrap items-start gap-2">
      <form action={approveAction} className="grid gap-2">
        <input type="hidden" name="requestId" value={requestId} />
        <SubmitButton state={approveState} pendingLabel="Aprovando..." size="sm" className="w-auto">Aprovar</SubmitButton>
        {approveState.error || approveState.success ? <FormMessage state={approveState} /> : null}
      </form>
      <form action={refuseAction} onReset={keepInput} ref={refuseRef} id={refuseFormId} className="grid gap-2">
        <input type="hidden" name="requestId" value={requestId} />
        <ConfirmDialog
          trigger={<Button type="button" variant="outline" size="sm" className="w-auto text-destructive">Recusar</Button>}
          title="Recusar este pedido?"
          description={
            <span className="grid gap-3">
              <span>O cliente não é avisado sozinho: depois de recusar, use o botão de WhatsApp para combinar outro horário.</span>
              {/* O modal é renderizado fora do <form>; o atributo `form` liga o campo a ele. */}
              <label className="grid gap-1 text-left text-xs text-muted-foreground">
                Motivo (opcional)
                <input form={refuseFormId} name="reason" maxLength={200} placeholder="Ex.: sem vaga nesse horário" className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" />
              </label>
            </span>
          }
          confirmLabel="Recusar pedido"
          cancelLabel="Voltar"
          destructive
          onConfirm={() => refuseRef.current?.requestSubmit()}
        />
        {refuseState.error || refuseState.success ? <FormMessage state={refuseState} /> : null}
      </form>
    </div>
  );
}
