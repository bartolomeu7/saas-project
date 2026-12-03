"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import {
  completeAppointmentAction,
  rescheduleAppointmentAction,
  setAppointmentStatusAction,
} from "@/lib/agenda/actions";
import { chargePackageSessionAction, reopenPackageSessionAction } from "@/lib/packages/actions";
import type { Appointment } from "@/types/appointment";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { daysBefore, MAX_BACKDATE_DAYS, shortDay } from "@/lib/agenda/late";
import { todayDateSaoPaulo } from "@/lib/timezone";

const initialState: ActionResult = {};

export function AppointmentStatusForm({
  appointmentId,
  status,
  label,
  destructive = false,
}: {
  appointmentId: string;
  status: "confirmed" | "completed" | "no_show" | "cancelled";
  label: string;
  destructive?: boolean;
}) {
  const [state, formAction] = useFormState(setAppointmentStatusAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();

  return (
    <form action={formAction} ref={formRef} id={formId}>
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="status" value={status} />
      {status === "cancelled" ? (
        <ConfirmDialog
          trigger={<Button type="button" variant="outline" size="sm" className="w-auto text-destructive">{label}</Button>}
          title="Cancelar este agendamento?"
          description={
            <span className="grid gap-3">
              <span>O horário fica livre. Para voltar a atender, será preciso criar um novo agendamento.</span>
              {/* O modal é renderizado fora do <form>; o atributo `form` liga o campo a ele. */}
              <label className="grid gap-1 text-left text-xs text-muted-foreground">
                Motivo (opcional)
                <input
                  form={formId}
                  name="reason"
                  maxLength={200}
                  placeholder="Ex: cliente desmarcou"
                  className="h-9 rounded-md border bg-background px-2 text-sm text-foreground"
                />
              </label>
            </span>
          }
          confirmLabel="Cancelar agendamento"
          cancelLabel="Voltar"
          destructive
          onConfirm={() => formRef.current?.requestSubmit()}
        />
      ) : (
        <SubmitButton state={state}
          pendingLabel="..."
          variant={destructive ? "outline" : "default"}
          className={destructive ? "w-auto text-destructive" : "w-auto"}
          size="sm"
        >
          {label}
        </SubmitButton>
      )}
      {state.error || state.success ? <div className="mt-2 max-w-xs"><FormMessage state={state} /></div> : null}
    </form>
  );
}

const COMPLETE_METHOD_KEY = "prime-ges:agenda:forma-de-recebimento";

const COMPLETE_METHOD_OPTIONS = [
  { value: "", label: "Cobrar depois (fica a receber)" },
  { value: "pix", label: "Recebi no Pix" },
  { value: "cash", label: "Recebi em dinheiro" },
  { value: "debit", label: "Recebi no débito" },
  { value: "credit", label: "Recebi no crédito" },
  { value: "other", label: "Recebi de outra forma" },
] as const;

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Concluir o atendimento já gera a venda (e o pagamento, se você marcar que recebeu), tudo de uma vez.
 * Sem forma de pagamento a venda fica "a receber". A última forma escolhida é lembrada neste aparelho.
 */
export function CompleteAppointmentForm({ appointment, registerOpen, canCourtesy = false }: { appointment: Appointment; registerOpen: boolean; canCourtesy?: boolean }) {
  const [state, formAction] = useFormState(completeAppointmentAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [method, setMethod] = useState("");
  const [amount, setAmount] = useState(String(appointment.price ?? 0));
  const price = Number(appointment.price ?? 0);
  const courtesy = method === "courtesy";
  // Atendimento de um dia anterior: dono e gerente podem registrar na data dele (até 60 dias).
  const day = todayDateSaoPaulo(new Date(appointment.starts_at));
  const late = daysBefore(day, todayDateSaoPaulo());
  const canBackdate = canCourtesy && late >= 1 && late <= MAX_BACKDATE_DAYS;
  const [atDate, setAtDate] = useState(true);
  const [paidWhen, setPaidWhen] = useState("service");
  const backdating = canBackdate && atDate;
  const paysThen = backdating && paidWhen === "service";

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COMPLETE_METHOD_KEY);
      if (saved && COMPLETE_METHOD_OPTIONS.some((option) => option.value === saved)) setMethod(saved);
    } catch {
      // sem armazenamento disponível: segue com o padrão (cobrar depois)
    }
  }, []);

  function chooseMethod(value: string) {
    setMethod(value);
    if (value === "courtesy") return;
    try {
      window.localStorage.setItem(COMPLETE_METHOD_KEY, value);
    } catch {
      // ignorar: só uma conveniência
    }
  }

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-2">
      <input type="hidden" name="appointmentId" value={appointment.id} />
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px]">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Recebimento
          <NativeSelect
            name="method"
            value={method}
            onChange={(event) => chooseMethod(event.target.value)}
            className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground"
          >
            {COMPLETE_METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
            {canCourtesy ? <option value="courtesy">Cortesia (sem cobrança)</option> : null}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Valor recebido
          <input
            name="amount"
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            value={method && !courtesy ? amount : ""}
            disabled={!method || courtesy}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={method && !courtesy ? "" : "—"}
            className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground disabled:opacity-50"
          />
        </label>
      </div>
      {canBackdate ? (
        <div className="grid gap-2 rounded-md border p-2 text-xs">
          <label className="flex items-start gap-2">
            <input type="checkbox" name="atServiceDate" checked={atDate} onChange={(event) => setAtDate(event.target.checked)} className="mt-0.5" />
            <span>Registrar na data do atendimento ({shortDay(day)}): venda, relatórios, comissão e pontos ficam nesse dia.</span>
          </label>
          {backdating && method && !courtesy ? (
            <label className="grid gap-1 text-muted-foreground">
              Quando você recebeu
              <NativeSelect name="paidWhen" value={paidWhen} onChange={(event) => setPaidWhen(event.target.value)} className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground">
                <option value="service">No dia do atendimento ({shortDay(day)})</option>
                <option value="today">Hoje</option>
              </NativeSelect>
            </label>
          ) : null}
        </div>
      ) : late >= 1 ? (
        <p className="text-xs text-muted-foreground">Este atendimento é de {shortDay(day)}, mas será registrado com a data de hoje.</p>
      ) : null}
      {courtesy ? (
        <label className="grid gap-1 text-xs text-muted-foreground">
          Motivo da cortesia
          <input name="courtesyReason" required minLength={3} maxLength={200} className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm text-foreground" />
        </label>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {courtesy
          ? `Nada é cobrado: ${formatMoney(price)} fica registrado como cortesia, fora do faturamento e da comissão, sem pontos.`
          : `Gera a venda de ${formatMoney(price)}${backdating ? ` com data de ${shortDay(day)}` : ""}${
              !method
                ? ` e deixa a receber (aparece em Contas a receber${backdating ? ", podendo já constar como vencida" : ""}).`
                : paysThen
                  ? ` e registra o recebimento no financeiro em ${shortDay(day)}, sem entrar no caixa de hoje.`
                  : " e registra o recebimento (entra no caixa aberto e no financeiro)."
            }`}
      </p>
      {method === "cash" && !registerOpen && !paysThen ? (
        <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
          ⚠ Não há caixa aberto: esse dinheiro não vai entrar no caixa.
        </p>
      ) : null}
      <SubmitButton state={state} pendingLabel="Concluindo..." successLabel="Concluído" size="sm" className="w-auto">
        Concluir serviço
      </SubmitButton>
      {state.error || state.success ? <FormMessage state={state} /> : null}
    </form>
  );
}

/** Atendimento só com sessões de pacote: já foi pago na venda do pacote, então concluir não cobra nem gera venda. */
export function CompletePackageForm({ appointment }: { appointment: Appointment }) {
  const [state, formAction] = useFormState(completeAppointmentAction, initialState);
  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="appointmentId" value={appointment.id} />
      <input type="hidden" name="packageOnly" value="1" />
      <p className="text-xs text-muted-foreground">Sessão de pacote: já foi paga na venda do pacote. Nada a cobrar agora.</p>
      <SubmitButton state={state} pendingLabel="Concluindo..." successLabel="Concluído" size="sm" className="w-auto">
        Concluir sessão
      </SubmitButton>
      {state.error || state.success ? <FormMessage state={state} /> : null}
    </form>
  );
}

/** Falta com sessão de pacote: por padrão a sessão volta ao pacote; quem atende pode descontá-la (e desfazer). */
export function PackageChargeForm({ appointmentId, charged }: { appointmentId: string; charged: boolean }) {
  const [state, formAction] = useFormState(chargePackageSessionAction, initialState);
  return (
    <form action={formAction} className="grid gap-2 rounded-lg border bg-muted/30 p-3">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="charge" value={charged ? "0" : "1"} />
      <p className="text-sm">{charged ? "A sessão desta falta foi descontada do pacote." : "A sessão desta falta não foi descontada do pacote."}</p>
      <SubmitButton state={state} pendingLabel="..." size="sm" className="w-auto">
        {charged ? "Devolver a sessão ao pacote" : "Descontar a sessão do pacote"}
      </SubmitButton>
      {state.error || state.success ? <FormMessage state={state} /> : null}
    </form>
  );
}

/** Dono e administrador: desfaz a conclusão de uma sessão de pacote (não há venda para cancelar). */
export function ReopenPackageSessionForm({ appointmentId }: { appointmentId: string }) {
  const [state, formAction] = useFormState(reopenPackageSessionAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form action={formAction} ref={formRef} className="grid gap-2">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <ConfirmDialog
        trigger={<Button type="button" variant="outline" size="sm" className="w-auto text-destructive">Estornar a sessão</Button>}
        title="Estornar esta sessão?"
        description="O atendimento volta a agendado e a sessão volta a ser reservada no pacote."
        confirmLabel="Estornar"
        cancelLabel="Voltar"
        destructive
        onConfirm={() => formRef.current?.requestSubmit()}
      />
      {state.error || state.success ? <FormMessage state={state} /> : null}
    </form>
  );
}

export function RescheduleForm({
  appointment,
  defaultValue,
}: {
  appointment: Appointment;
  defaultValue: string;
}) {
  const [state, formAction] = useFormState(rescheduleAppointmentAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-2 sm:grid-cols-[1fr_auto]">
      <input type="hidden" name="appointmentId" value={appointment.id} />
      <input name="startsAt" type="datetime-local" defaultValue={defaultValue} className="h-9 rounded-md border bg-background px-2 text-sm" />
      <SubmitButton state={state} pendingLabel="..." size="sm" className="w-auto">Reagendar</SubmitButton>
      <div className="sm:col-span-2">{state.error || state.success ? <FormMessage state={state} /> : null}</div>
    </form>
  );
}
