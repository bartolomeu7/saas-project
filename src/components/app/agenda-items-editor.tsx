"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { setAppointmentItemsAction } from "@/lib/agenda/actions";
import { itemTotals, rowsFromAppointment, type ItemCatalog } from "@/lib/agenda/items";
import type { Appointment } from "@/types/appointment";
import { ItemsFields } from "@/components/app/agenda-items-fields";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { toastOnSuccess } from "@/lib/toast-on-success";

const initialState: ActionResult = {};
const save = toastOnSuccess(setAppointmentItemsAction);
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** A comanda de um atendimento aberto: troca a lista inteira e, se quiser, a duração total. */
export function AppointmentItemsEditor({ appointment, catalog }: { appointment: Appointment; catalog: ItemCatalog }) {
  const [state, formAction] = useFormState(save, initialState);
  const keepInput = useKeepInputOnError(state);
  const professionalId = appointment.professional_id ?? "";
  const [rows, setRows] = useState(() => rowsFromAppointment(appointment));
  // Se a duração atual é a soma dos serviços, fica "automática" (vazia); se foi ajustada à mão, é mantida.
  const [duration, setDuration] = useState(() =>
    itemTotals(rowsFromAppointment(appointment), professionalId, catalog).minutes === appointment.duration_minutes ? "" : String(appointment.duration_minutes)
  );
  const totals = itemTotals(rows, professionalId, catalog);

  return (
    <form action={formAction} onReset={keepInput} className="grid grid-cols-1 gap-3">
      <input type="hidden" name="appointmentId" value={appointment.id} />
      <input type="hidden" name="items" value={JSON.stringify(rows)} />
      <ItemsFields rows={rows} onChange={setRows} catalog={catalog} professionalId={professionalId} />
      <label className="grid gap-1 text-xs text-muted-foreground">
        Duração total (min)
        <input name="durationMinutes" type="number" min="1" max="1440" inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} placeholder={String(totals.minutes)} className="h-10 w-full rounded-md border bg-background px-3 text-sm text-foreground" />
        <span>Em branco, vale a soma dos serviços.</span>
      </label>
      <p className="text-sm">Novo total: <strong>{totals.invalid ? "confira preços e quantidades" : money(totals.total)}</strong></p>
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-fit">Salvar itens</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
