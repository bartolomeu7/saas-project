"use client";

import { useRef } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { closeCustomerPackageAction, extendCustomerPackageAction } from "@/lib/packages/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Dono e administrador: prorrogar a validade ou encerrar o saldo de um pacote do cliente. */
export function PackageAdminForms({ packageId, minDate, unpaid = false }: { packageId: string; minDate: string; unpaid?: boolean }) {
  const [extendState, extendAction] = useFormState(extendCustomerPackageAction, initialState);
  const [closeState, closeAction] = useFormState(closeCustomerPackageAction, initialState);
  const keepInput = useKeepInputOnError(extendState);
  const closeRef = useRef<HTMLFormElement>(null);
  const closeFormId = `fechar-${packageId}`;

  return (
    <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2">
      <form action={extendAction} onReset={keepInput} className="grid gap-2">
        <input type="hidden" name="packageId" value={packageId} />
        <label className="grid gap-1 text-xs text-muted-foreground">
          Prorrogar até
          <input name="expiresOn" type="date" min={minDate} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" required />
        </label>
        <SubmitButton state={extendState} pendingLabel="..." size="sm" className="w-auto">Prorrogar</SubmitButton>
        {extendState.error || extendState.success ? <FormMessage state={extendState} /> : null}
      </form>
      <form action={closeAction} ref={closeRef} id={closeFormId} className="grid content-start gap-2">
        <input type="hidden" name="packageId" value={packageId} />
        <ConfirmDialog
          trigger={<Button type="button" variant="outline" size="sm" className="w-fit text-destructive">Encerrar o saldo</Button>}
          title="Encerrar este pacote?"
          description={
            <span className="grid gap-3">
              <span>As sessões que sobraram deixam de poder ser agendadas. A devolução de dinheiro, se houver, é combinada fora do sistema e lançada como despesa.</span>
              {unpaid ? (
                <strong className="text-amber-700 dark:text-amber-400">
                  Atenção: a venda deste pacote ainda não foi paga e continua em Contas a receber depois de encerrar. Se não for cobrar e nenhuma sessão foi usada, cancele a venda em vez de encerrar.
                </strong>
              ) : null}
              {/* O modal é renderizado fora do <form>; o atributo `form` liga o campo a ele. */}
              <label className="grid gap-1 text-left text-xs text-muted-foreground">
                Motivo (opcional)
                <input form={closeFormId} name="reason" maxLength={300} placeholder="Ex.: cliente desistiu" className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" />
              </label>
            </span>
          }
          confirmLabel="Encerrar pacote"
          cancelLabel="Voltar"
          destructive
          onConfirm={() => closeRef.current?.requestSubmit()}
        />
        {closeState.error || closeState.success ? <FormMessage state={closeState} /> : null}
      </form>
    </div>
  );
}
