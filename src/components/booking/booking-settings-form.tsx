"use client";

import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { saveBookingSettingsAction } from "@/lib/booking/staff-actions";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { toastOnSuccess } from "@/lib/toast-on-success";

const initialState: ActionResult = {};
const save = toastOnSuccess(saveBookingSettingsAction);
const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const label = "grid gap-1 text-xs text-muted-foreground";

const NOTICE_HOURS = [0, 1, 2, 4, 8, 12, 24, 48, 72];
const DAYS_AHEAD = [7, 14, 30, 60, 90];

export interface BookingSettingsValues {
  enabled: boolean;
  min_notice_hours: number;
  max_days_ahead: number;
  step_minutes: number;
  notice: string;
}

/** Liga o link de agendamento e escolhe o que aparece nele. A página que usa este formulário o remonta (key) ao salvar. */
export function BookingSettingsForm({
  values,
  services,
  professionals,
}: {
  values: BookingSettingsValues;
  services: { id: string; name: string; online: boolean }[];
  professionals: { id: string; name: string; online: boolean }[];
}) {
  const [state, formAction] = useFormState(save, initialState);
  const keepInput = useKeepInputOnError(state);
  const hours = NOTICE_HOURS.includes(values.min_notice_hours) ? NOTICE_HOURS : [...NOTICE_HOURS, values.min_notice_hours].sort((a, b) => a - b);
  const days = DAYS_AHEAD.includes(values.max_days_ahead) ? DAYS_AHEAD : [...DAYS_AHEAD, values.max_days_ahead].sort((a, b) => a - b);

  return (
    <form action={formAction} onReset={keepInput} className="grid max-w-xl gap-5 [overflow-wrap:anywhere]">
      <label className="flex items-start gap-3 rounded-lg border p-3">
        <input type="checkbox" name="enabled" defaultChecked={values.enabled} className="mt-1 h-4 w-4" />
        <span className="grid gap-0.5 text-sm">
          <span className="font-medium">Link de agendamento ligado</span>
          <span className="text-xs text-muted-foreground">Desligado, o endereço responde &ldquo;página não encontrada&rdquo;. Para ligar, escolha pelo menos um serviço e um profissional.</span>
        </span>
      </label>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Serviços que aparecem no link</legend>
        {services.length ? (
          services.map((service) => (
            <label key={service.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="serviceIds" value={service.id} defaultChecked={service.online} className="h-4 w-4" />
              {service.name}
            </label>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum serviço ativo.</p>
        )}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Profissionais que aparecem no link</legend>
        <p className="text-xs text-muted-foreground">Só há horários para quem tem expediente cadastrado e faz o serviço escolhido.</p>
        {professionals.length ? (
          professionals.map((person) => (
            <label key={person.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="professionalIds" value={person.id} defaultChecked={person.online} className="h-4 w-4" />
              {person.name}
            </label>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum profissional ativo.</p>
        )}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className={label}>
          Antecedência mínima
          <NativeSelect name="minNoticeHours" defaultValue={String(values.min_notice_hours)} className={field}>
            {hours.map((hour) => (
              <option key={hour} value={hour}>{hour === 0 ? "Sem antecedência" : `${hour} h`}</option>
            ))}
          </NativeSelect>
        </label>
        <label className={label}>
          Até quantos dias à frente
          <NativeSelect name="maxDaysAhead" defaultValue={String(values.max_days_ahead)} className={field}>
            {days.map((day) => (
              <option key={day} value={day}>{day} dias</option>
            ))}
          </NativeSelect>
        </label>
        <label className={label}>
          Intervalo dos horários
          <NativeSelect name="stepMinutes" defaultValue={String(values.step_minutes)} className={field}>
            {[15, 30, 60].map((minutes) => (
              <option key={minutes} value={minutes}>{minutes} min</option>
            ))}
          </NativeSelect>
        </label>
      </div>

      <label className={label}>
        Aviso na página (opcional)
        <textarea name="notice" rows={2} maxLength={300} defaultValue={values.notice} placeholder="Ex.: Chegue 10 minutos antes." className="rounded-md border bg-background px-3 py-2 text-sm text-foreground" />
      </label>

      <SubmitButton state={state} pendingLabel="Salvando..." className="w-fit">Salvar</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
