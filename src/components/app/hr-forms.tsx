"use client";

import { useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import {
  addAdjustmentAction,
  cancelPaymentAction,
  cancelVacationAction,
  closePayrollAction,
  closeThirteenthAction,
  closeVacationPayAction,
  closePeriodAction,
  deleteAdjustmentAction,
  payPaymentAction,
  reverseAdvanceAction,
  saveHrSettingsAction,
  scheduleVacationAction,
  setAttendanceAction,
} from "@/lib/hr/actions";
import { FormMessage } from "@/components/shared/auth/form-message";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { cn } from "@/lib/utils";
import { validateVacationSplit } from "@/lib/hr/payroll";
import { formatCurrency } from "@/lib/format";
import { parseMoneyInput } from "@/lib/parse-money";

const initialState: ActionResult = {};
const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

export interface AttendanceDay {
  date: string;
  /** "seg 03" */
  label: string;
  quantity: number | null;
  locked: boolean;
  future: boolean;
  weekend: boolean;
}

const CHOICES: { value: string; label: string; quantity: number }[] = [
  { value: "1", label: "Inteiro", quantity: 1 },
  { value: "0.5", label: "Meio", quantity: 0.5 },
  { value: "0", label: "Falta", quantity: 0 },
];

/** Lista os dias do mês com 3 botões por dia (inteiro, meio dia, falta); clicar de novo no marcado apaga. */
export function AttendanceDays({ employeeId, days }: { employeeId: string; days: AttendanceDay[] }) {
  const [state, formAction] = useFormState(setAttendanceAction, initialState);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <ul className="divide-y rounded-lg border" aria-label="Presença por dia">
        {days.map((day) => (
          <li key={day.date} className={cn("flex flex-wrap items-center justify-between gap-2 px-3 py-2", day.weekend && "bg-muted/30")}>
            <span className={cn("w-20 text-sm", day.future && "text-muted-foreground")}>{day.label}</span>
            {day.locked ? (
              <span className="text-xs text-muted-foreground">
                {day.quantity === 1 ? "Inteiro" : day.quantity === 0.5 ? "Meio dia" : "Falta"} · já pago
              </span>
            ) : day.future ? (
              <span className="text-xs text-muted-foreground">—</span>
            ) : (
              <span className="flex gap-1" role="group" aria-label={`Presença em ${day.label}`}>
                {CHOICES.map((choice) => {
                  const active = day.quantity === choice.quantity;
                  return (
                    <button
                      key={choice.value}
                      type="submit"
                      name="pick"
                      value={`${day.date}|${active ? "clear" : choice.value}`}
                      aria-pressed={active}
                      className={cn(
                        "h-9 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? choice.quantity === 0
                            ? "border-destructive bg-destructive text-destructive-foreground"
                            : "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background hover:bg-accent"
                      )}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </span>
            )}
          </li>
        ))}
      </ul>
      {/* Abaixo da lista (e não acima): o aviso não empurra os botões e ninguém marca o dia errado. */}
      <FormMessage state={state} />
    </form>
  );
}

/** Marcar vários dias de uma vez (ex.: toda a semana como dia inteiro). */
export function AttendanceRangeForm({ employeeId, today }: { employeeId: string; today: string }) {
  const [state, formAction] = useFormState(setAttendanceAction, initialState);
  const keepInput = useKeepInputOnError(state);
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="employeeId" value={employeeId} />
      <div className="sm:col-span-4"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="range_from">De</Label>
        <Input id="range_from" name="from" type="date" max={today} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="range_to">Até</Label>
        <Input id="range_to" name="to" type="date" max={today} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="range_quantity">Marcar como</Label>
        <NativeSelect id="range_quantity" name="quantity" defaultValue="1" className={selectClass}>
          <option value="1">Dia inteiro</option>
          <option value="0.5">Meio dia</option>
          <option value="0">Falta</option>
          <option value="clear">Apagar marcações</option>
        </NativeSelect>
      </div>
      <SubmitButton state={state} pendingLabel="Marcando..." successLabel="Marcado">Marcar período</SubmitButton>
    </form>
  );
}

export function AdjustmentForm({ employeeId, today, usualAmount }: { employeeId: string; today: string; usualAmount: number }) {
  const [state, formAction] = useFormState(addAdjustmentAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [kind, setKind] = useState("advance");
  const [amount, setAmount] = useState("");
  const highAdvance = kind === "advance" && (parseMoneyInput(amount) ?? 0) > usualAmount;
  // Lançado: o valor sai do campo para um segundo clique não lançar de novo.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.success) setAmount("");
  }
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="adj_kind">Tipo</Label>
        <NativeSelect id="adj_kind" name="kind" value={kind} onChange={(event) => setKind(event.target.value)} className={selectClass}>
          <option value="advance">Vale (adiantamento já pago)</option>
          <option value="deduction">Desconto</option>
          <option value="bonus">Bônus / gorjeta</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="adj_amount">Valor (R$)</Label>
        <Input id="adj_amount" name="amount" inputMode="decimal" placeholder="0,00" required value={amount} onChange={(event) => setAmount(event.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="adj_date">Data</Label>
        <Input id="adj_date" name="occurred_on" type="date" defaultValue={today} max={today} />
      </div>
      <div className="flex flex-col gap-2" hidden={kind !== "advance"}>
        <Label htmlFor="adj_method">Se for vale: como foi pago?</Label>
        <NativeSelect id="adj_method" name="method" defaultValue="cash" className={selectClass}>
          <option value="cash">Dinheiro (sai do caixa aberto)</option>
          <option value="pix">Pix</option>
          <option value="other">Outro</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor="adj_desc">Observação</Label>
        <Input id="adj_desc" name="description" maxLength={300} placeholder="Ex.: adiantamento para passagem" />
      </div>
      {highAdvance && (
        <label className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm sm:col-span-2">
          <input type="checkbox" required className="mt-0.5" />
          <span>Este vale passa de {formatCurrency(usualAmount)}, o valor de um mês deste funcionário. Confirmo que está certo.</span>
        </label>
      )}
      <p className="text-xs text-muted-foreground sm:col-span-2">
        O vale já sai do Financeiro/Caixa na hora e é descontado no próximo fechamento. Desconto e bônus só entram no fechamento.
      </p>
      <SubmitButton state={state} pendingLabel="Registrando..." successLabel="Registrado" className="w-full sm:w-fit">Registrar</SubmitButton>
    </form>
  );
}

export function DeleteAdjustmentButton({ adjustmentId, employeeId }: { adjustmentId: string; employeeId: string }) {
  const [state, formAction] = useFormState(deleteAdjustmentAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form action={formAction} className="inline" ref={formRef}>
      <input type="hidden" name="adjustmentId" value={adjustmentId} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <ConfirmDialog
        trigger={<Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-destructive hover:text-destructive">Apagar</Button>}
        title="Apagar este lançamento?"
        description="Ele deixa de entrar no próximo fechamento. Vales já pagos continuam no Financeiro."
        confirmLabel="Apagar"
        cancelLabel="Voltar"
        destructive
        onConfirm={() => formRef.current?.requestSubmit()}
      />
      <FormMessage state={state} />
    </form>
  );
}

export function ReverseAdvanceButton({ adjustmentId, employeeId }: { adjustmentId: string; employeeId: string }) {
  const [state, formAction] = useFormState(reverseAdvanceAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form action={formAction} className="inline" ref={formRef}>
      <input type="hidden" name="adjustmentId" value={adjustmentId} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <ConfirmDialog
        trigger={<Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-destructive hover:text-destructive">Estornar vale</Button>}
        title="Estornar este vale?"
        description="A despesa é cancelada no Financeiro e o vale deixa de ser descontado. Se foi em dinheiro, o valor volta para o caixa aberto."
        confirmLabel="Estornar"
        cancelLabel="Voltar"
        destructive
        onConfirm={() => formRef.current?.requestSubmit()}
      />
      <FormMessage state={state} />
    </form>
  );
}

export function ClosePeriodForm({
  employeeId,
  start,
  end,
  dueOn,
}: {
  employeeId: string;
  start: string;
  end: string;
  dueOn: string;
}) {
  const [state, formAction] = useFormState(closePeriodAction, initialState);
  const keepInput = useKeepInputOnError(state);
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="period_start" value={start} />
      <input type="hidden" name="period_end" value={end} />
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="close_due">Data prevista do pagamento</Label>
        <Input id="close_due" name="due_on" type="date" defaultValue={dueOn} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="close_notes">Observação (sai no recibo)</Label>
        <Input id="close_notes" name="notes" maxLength={1000} />
      </div>
      <SubmitButton state={state} pendingLabel="Fechando..." successLabel="Fechado" className="w-full sm:w-fit">Fechar período e gerar pagamento</SubmitButton>
    </form>
  );
}

export function PayPaymentForm({ paymentId, today, defaultMethod }: { paymentId: string; today: string; defaultMethod?: string }) {
  const [state, formAction] = useFormState(payPaymentAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-3 sm:items-end">
      <input type="hidden" name="paymentId" value={paymentId} />
      <div className="sm:col-span-3"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pay_method">Como foi pago?</Label>
        <NativeSelect id="pay_method" name="method" defaultValue={defaultMethod ?? "pix"} className={selectClass}>
          <option value="cash">Dinheiro (sai do caixa aberto)</option>
          <option value="pix">Pix</option>
          <option value="other">Outro</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pay_date">Data do pagamento</Label>
        <Input id="pay_date" name="paid_on" type="date" defaultValue={today} max={today} />
      </div>
      <PayConfirmButton onConfirm={() => formRef.current?.requestSubmit()} />
    </form>
  );
}

/** Pagamento marcado como pago não tem estorno: pergunta antes. */
function PayConfirmButton({ onConfirm }: { onConfirm: () => void }) {
  const { pending } = useFormStatus();
  return (
    <ConfirmDialog
      title="Marcar como pago?"
      description="O valor é lançado como despesa no Financeiro. Depois de pago não dá para desfazer."
      confirmLabel="Marcar como pago"
      onConfirm={onConfirm}
      trigger={<Button type="button" disabled={pending} className="w-full">{pending ? "Registrando..." : "Marcar como pago"}</Button>}
    />
  );
}

export function CancelPaymentButton({ paymentId }: { paymentId: string }) {
  const [state, formAction] = useFormState(cancelPaymentAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form action={formAction} ref={formRef}>
      <input type="hidden" name="paymentId" value={paymentId} />
      <FormMessage state={state} />
      <ConfirmDialog
        trigger={<Button type="button" variant="outline" size="sm">Cancelar este pagamento</Button>}
        title="Cancelar este pagamento?"
        description="Os dias e lançamentos voltam a ficar em aberto para fechar o período de novo."
        confirmLabel="Cancelar pagamento"
        cancelLabel="Voltar"
        destructive
        onConfirm={() => formRef.current?.requestSubmit()}
      />
    </form>
  );
}

export function ClosePayrollForm({
  employeeId,
  month,
  overtime50,
  overtime100,
  absences,
  vacationDays,
  dueOn,
}: {
  employeeId: string;
  month: string;
  overtime50: string;
  overtime100: string;
  absences: string;
  vacationDays: string;
  dueOn: string;
}) {
  const [state, formAction] = useFormState(closePayrollAction, initialState);
  const keepInput = useKeepInputOnError(state);
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="overtime50" value={overtime50} />
      <input type="hidden" name="overtime100" value={overtime100} />
      <input type="hidden" name="absences" value={absences} />
      <input type="hidden" name="vacation_days" value={vacationDays} />
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="payroll_due">Data prevista do pagamento</Label>
        <Input id="payroll_due" name="due_on" type="date" defaultValue={dueOn} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="payroll_notes">Observação (sai no recibo)</Label>
        <Input id="payroll_notes" name="notes" maxLength={1000} />
      </div>
      <SubmitButton state={state} pendingLabel="Fechando..." successLabel="Fechado" className="w-full sm:w-fit">Fechar folha e gerar pagamento</SubmitButton>
    </form>
  );
}

export function HrSettingsForm({ regime, inssPercent }: { regime: "simples" | "mei" | "other"; inssPercent: string }) {
  const [state, formAction] = useFormState(saveHrSettingsAction, initialState);
  const keepInput = useKeepInputOnError(state);
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4 rounded-lg border p-4">
      <FormMessage state={state} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Regime da empresa</legend>
        {(
          [
            ["simples", "Simples Nacional", "O INSS patronal já está dentro do DAS. A folha estimada não soma INSS patronal separado."],
            ["mei", "MEI", "Paga 3% de INSS sobre o salário e 8% de FGTS. Só pode ter 1 empregado, com salário de até 1 mínimo (ou o piso da categoria)."],
            ["other", "Outro regime", "Informe o percentual de INSS patronal que o seu contador indicou."],
          ] as const
        ).map(([key, title, description]) => (
          <label key={key} className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm hover:bg-accent">
            <input type="radio" name="employer_regime" value={key} defaultChecked={regime === key} className="mt-1" />
            <span>
              <span className="font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-2 sm:max-w-xs">
        <Label htmlFor="employer_inss_percent">Percentual de INSS patronal (só para “Outro regime”)</Label>
        <Input id="employer_inss_percent" name="employer_inss_percent" inputMode="decimal" defaultValue={inssPercent} placeholder="20,00" />
      </div>
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-full sm:w-fit">Salvar configurações</SubmitButton>
    </form>
  );
}

export function ScheduleVacationForm({
  employeeId,
  periods,
  minStart,
}: {
  employeeId: string;
  /** Períodos aquisitivos que já terminaram (podem ter férias programadas). */
  periods: { start: string; label: string; remaining: number; entitled: number; scheduled: number[]; minStart: string; concessiveEnd: string }[];
  minStart: string;
}) {
  const [state, formAction] = useFormState(scheduleVacationAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const firstWithRoom = periods.find((period) => period.remaining > 0) ?? periods[0];
  const [periodStart, setPeriodStart] = useState(firstWithRoom?.start ?? "");
  const [days, setDays] = useState(30);
  const period = periods.find((row) => row.start === periodStart) ?? firstWithRoom;
  // Mesma regra do banco, conferida enquanto a pessoa digita: ela vê o problema antes de enviar.
  const localError = period && period.remaining > 0 ? validateVacationSplit({ entitled: period.entitled, existingDays: period.scheduled, days }) : null;
  const [startOn, setStartOn] = useState("");
  const late = Boolean(period && startOn > period.concessiveEnd);
  // Depois de programar, sugere o saldo (senão os dias antigos acusam erro junto do aviso de sucesso).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.success) {
      setStartOn("");
      if (period?.remaining) setDays(period.remaining);
    }
  }
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor="vac_period">Período aquisitivo</Label>
        <NativeSelect id="vac_period" name="acquisition_start" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} className={selectClass}>
          {periods.map((period) => (
            <option key={period.start} value={period.start}>{period.label} — restam {period.remaining} dia(s)</option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="vac_start">Primeiro dia das férias</Label>
        <Input id="vac_start" name="start_on" type="date" min={period?.minStart ?? minStart} onChange={(event) => setStartOn(event.target.value)} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="vac_days">Dias (5 a 30)</Label>
        <Input id="vac_days" name="days" type="number" min={5} max={30} value={days} onChange={(event) => setDays(Number(event.target.value))} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="vac_absences">Faltas injustificadas no período (só no 1º lançamento)</Label>
        <Input id="vac_absences" name="absences" type="number" min={0} max={365} defaultValue={0} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="vac_notes">Observação</Label>
        <Input id="vac_notes" name="notes" maxLength={500} />
      </div>
      {late && (
        <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm sm:col-span-2" role="status">
          Essa data passa do prazo para gozar este período. Férias fora do prazo podem ter de ser pagas em dobro — confira com seu contador.
        </p>
      )}
      {localError ? (
        <p className="text-sm text-destructive sm:col-span-2" role="alert">{localError}</p>
      ) : (
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Regras: até 3 períodos, nenhum com menos de 5 dias e um com pelo menos 14. Até 5 faltas = 30 dias; 6 a 14 = 24; 15 a 23 = 18; 24 a 32 = 12.
        </p>
      )}
      <SubmitButton state={state} pendingLabel="Programando..." successLabel="Programado" disabled={Boolean(localError) || period?.remaining === 0} className="w-full sm:w-fit">Programar férias</SubmitButton>
    </form>
  );
}

export function CancelVacationButton({ vacationId, employeeId }: { vacationId: string; employeeId: string }) {
  const [state, formAction] = useFormState(cancelVacationAction, initialState);
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="vacationId" value={vacationId} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <Button type="submit" variant="ghost" size="sm" className="h-8 px-2 text-destructive hover:text-destructive">Cancelar</Button>
      <FormMessage state={state} />
    </form>
  );
}

export function GenerateVacationPayButton({ vacationId, employeeId }: { vacationId: string; employeeId: string }) {
  const [state, formAction] = useFormState(closeVacationPayAction, initialState);
  return (
    <form action={formAction} className="inline">
      <input type="hidden" name="vacationId" value={vacationId} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <Button type="submit" size="sm" className="h-8">Gerar pagamento</Button>
      <FormMessage state={state} />
    </form>
  );
}

export function ThirteenthButton({
  employeeId,
  year,
  installment,
  askFirstElsewhere,
  label,
}: {
  employeeId: string;
  year: number;
  installment: 1 | 2;
  /** Na 2ª parcela, deixa marcar que a 1ª foi paga fora do sistema. */
  askFirstElsewhere?: boolean;
  label: string;
}) {
  const [state, formAction] = useFormState(closeThirteenthAction, initialState);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="year" value={year} />
      <input type="hidden" name="installment" value={installment} />
      {askFirstElsewhere ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name="first_elsewhere" /> A 1ª parcela foi paga fora do sistema
        </label>
      ) : null}
      <Button type="submit" size="sm">{label}</Button>
      <FormMessage state={state} />
    </form>
  );
}
