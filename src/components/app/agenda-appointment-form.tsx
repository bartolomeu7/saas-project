"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { createAppointmentAction } from "@/lib/agenda/actions";
import { listCustomerCreditsAction } from "@/lib/packages/actions";
import type { UsableCredit } from "@/lib/packages/parse";
import { createProfessionalBlockAction } from "@/lib/team/actions";
import { CustomerPicker, type PickedCustomer } from "@/components/app/agenda-customer-picker";
import { ItemsFields } from "@/components/app/agenda-items-fields";
import { itemTotals, type ItemRow } from "@/lib/agenda/items";
import { weekAfter } from "@/lib/agenda/slots";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { NativeSelect } from "@/components/ui/native-select";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { cn } from "@/lib/utils";

const initialState: ActionResult = {};
const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3";
const label = "grid grid-cols-1 gap-1 text-sm";

export interface AgendaFormData {
  services: { id: string; name: string; duration_minutes: number; sale_price: number }[];
  professionals: { id: string; display_name: string; color: string }[];
  /** serviços que cada profissional faz, com duração e preço próprios quando houver */
  links: { professional_id: string; service_id: string; duration_override_minutes: number | null; price_override: number | null }[];
  recentServiceIds: string[];
  products: { id: string; name: string; sale_price: number; stock_quantity: number; tracks_stock?: boolean }[];
  /** só dono e administrador bloqueiam horário (regra do banco) */
  canBlock: boolean;
  /** só dono e administrador estornam sessão de pacote (regra do banco) */
  canManagePackages: boolean;
  /** só dono e administrador dão cortesia (regra do banco) */
  canCourtesy?: boolean;
}

interface AppointmentFormProps {
  date: string;
  data: AgendaFormData;
  defaultStartsAt?: string;
  defaultProfessionalId?: string;
  onSuccess?: () => void;
}

/** Agora em São Paulo no formato do campo datetime-local (AAAA-MM-DDTHH:mm). */
function nowSaoPauloLocal(): string {
  return new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T").slice(0, 16);
}

/** Avisos (não bloqueiam): horário que já passou e atendimento que termina depois da meia-noite. */
export function scheduleWarnings(startsAt: string, durationMinutes: number, nowLocal: string): string[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(startsAt);
  if (!match) return [];
  const warnings: string[] = [];
  if (startsAt < nowLocal) warnings.push("Esse horário já passou. Confira a data se não quiser registrar um atendimento passado.");
  if (durationMinutes > 0) {
    const [y, mo, d, h, mi] = match.slice(1).map(Number) as [number, number, number, number, number];
    const start = Date.UTC(y, mo - 1, d, h, mi);
    const end = new Date(start + durationMinutes * 60000);
    // Termina exatamente às 00:00 do dia seguinte = ainda cabe no dia; só avisa se passar disso.
    const endsExactlyAtMidnight = end.getTime() === Date.UTC(y, mo - 1, d + 1);
    if (end.getUTCDate() !== d && !endsExactlyAtMidnight) {
      const hh = String(end.getUTCHours()).padStart(2, "0");
      const mm = String(end.getUTCMinutes()).padStart(2, "0");
      warnings.push(`Esse atendimento termina depois da meia-noite (${hh}:${mm} do dia seguinte). Confira o horário.`);
    }
  }
  return warnings;
}

/** Marcar um atendimento ou bloquear um horário, na mesma tela. */
export function AppointmentForm(props: AppointmentFormProps) {
  const [mode, setMode] = useState<"appointment" | "block">("appointment");
  const canBlock = props.data.canBlock && props.data.professionals.length > 0;

  return (
    <div className="grid grid-cols-1 gap-4">
      {canBlock ? (
        <div role="group" aria-label="O que marcar" className="flex w-fit gap-1 rounded-full border p-0.5">
          {([["appointment", "Atendimento"], ["block", "Bloqueio"]] as const).map(([key, text]) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={cn("rounded-full px-3 py-1 text-xs", mode === key && "bg-primary text-primary-foreground")}>
              {text}
            </button>
          ))}
        </div>
      ) : null}
      {canBlock && mode === "block" ? <BlockForm {...props} /> : <ServiceForm {...props} />}
    </div>
  );
}

function ServiceForm({ date, data, defaultStartsAt, defaultProfessionalId, onSuccess }: AppointmentFormProps) {
  const { services, professionals, links, recentServiceIds } = data;
  const [state, formAction] = useFormState(createAppointmentAction, initialState);
  const [serviceId, setServiceId] = useState(recentServiceIds.find((id) => services.some((row) => row.id === id)) ?? services[0]?.id ?? "");
  const [professionalId, setProfessionalId] = useState(defaultProfessionalId ?? "");
  const [startsAt, setStartsAt] = useState(defaultStartsAt ?? date + "T08:00");
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [credits, setCredits] = useState<UsableCredit[]>([]);
  const [useCredit, setUseCredit] = useState(true);
  const [duration, setDuration] = useState("");
  const [price, setPrice] = useState("");
  const [repeat, setRepeat] = useState("");
  const [times, setTimes] = useState("4");
  const [moreDates, setMoreDates] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [extras, setExtras] = useState<ItemRow[]>([]);
  const [nowLocal, setNowLocal] = useState("");
  useEffect(() => setNowLocal(nowSaoPauloLocal()), [startsAt]);

  // Pacotes do cliente escolhido (lidos no servidor): se ele tem saldo deste serviço, oferece usar a sessão.
  const customerId = customer?.id;
  useEffect(() => {
    let cancelled = false;
    setCredits([]);
    if (customerId) {
      listCustomerCreditsAction(customerId).then((rows) => { if (!cancelled) setCredits(rows); }).catch(() => undefined);
    }
    return () => { cancelled = true; };
  }, [customerId]);

  const does = (professional: string, service: string) => links.some((link) => link.professional_id === professional && link.service_id === service);
  // Um profissional que não faz o serviço seria recusado pelo banco: volta para "sem profissional".
  const chosen = professionalId && does(professionalId, serviceId) ? professionalId : "";
  const service = services.find((row) => row.id === serviceId);
  const link = links.find((row) => row.professional_id === chosen && row.service_id === serviceId);
  const defaultDuration = link?.duration_override_minutes ?? service?.duration_minutes ?? 0;
  const defaultPrice = link?.price_override ?? service?.sale_price ?? 0;
  // Com itens extras, a duração em branco é a soma dos serviços e o total aparece abaixo da lista.
  const catalog = { services, products: data.products, links };
  const credit = credits.find((row) => row.service_id === serviceId);
  const usingPackage = Boolean(credit && useCredit);
  const mainRow = { key: serviceId ? `service:${serviceId}` : "", quantity: "1", price, ...(usingPackage && credit ? { credit: credit.credit_id } : {}) };
  const plannedCount = repeat === "dates" ? 1 + moreDates.length : repeat ? Number(times) || 1 : 1;
  const totals = itemTotals([mainRow, ...extras], chosen, catalog);
  const shownDuration = extras.length ? totals.minutes : defaultDuration;
  const warnings = nowLocal ? scheduleWarnings(startsAt, Number(duration) || shownDuration, nowLocal) : [];
  const recent = recentServiceIds.flatMap((id) => services.filter((row) => row.id === id));
  const option = (row: (typeof services)[number]) => <option key={row.id} value={row.id}>{row.name}</option>;

  useEffect(() => {
    if (!state.success) return;
    setCustomer(null);
    setDuration("");
    setPrice("");
    setRepeat("");
    setUseCredit(true);
    setMoreDates([]);
    setNotes("");
    setExtras([]);
    if (state.code !== "partial") onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    // Todos os campos são controlados: o "limpar" automático do React é cancelado e a limpeza é a do efeito acima.
    <form action={formAction} onReset={(event) => event.preventDefault()} className="grid grid-cols-1 gap-4">
      <CustomerPicker value={customer} onChange={setCustomer} />
      <label className={label}>
        Serviço
        <NativeSelect name="serviceId" value={serviceId} onChange={(event) => setServiceId(event.target.value)} className={field} required>
          <option value="">Selecione...</option>
          {recent.length ? (
            <>
              <optgroup label="Usados recentemente">{recent.map(option)}</optgroup>
              <optgroup label="Outros serviços">{services.filter((row) => !recentServiceIds.includes(row.id)).map(option)}</optgroup>
            </>
          ) : (
            services.map(option)
          )}
        </NativeSelect>
      </label>
      {credit ? (
        <label className="flex items-start gap-2 rounded-md border bg-muted/30 p-2 text-sm">
          <input type="checkbox" checked={useCredit} onChange={(event) => setUseCredit(event.target.checked)} className="mt-1" />
          <span className="grid gap-1">
            <span>Usar uma sessão do pacote <strong>{credit.package_name}</strong> (restam {credit.remaining}). Sem cobrança.</span>
            {usingPackage && credit.expires_on && startsAt.slice(0, 10) > credit.expires_on ? (
              <span role="status" className="text-xs text-amber-700 dark:text-amber-400">⚠ O pacote vence em {credit.expires_on.split("-").reverse().join("/")}; este horário fica depois e será recusado.</span>
            ) : null}
            {usingPackage && plannedCount > credit.remaining ? (
              <span role="status" className="text-xs text-amber-700 dark:text-amber-400">⚠ Só restam {credit.remaining}: as demais datas serão recusadas.</span>
            ) : null}
          </span>
        </label>
      ) : null}
      {usingPackage && credit ? <input type="hidden" name="packageCreditId" value={credit.credit_id} /> : null}
      <label className={label}>
        Profissional
        <NativeSelect name="professionalId" value={chosen} onChange={(event) => setProfessionalId(event.target.value)} className={field}>
          <option value="">Sem profissional definido</option>
          {professionals.map((row) => {
            const able = does(row.id, serviceId);
            return <option key={row.id} value={row.id} disabled={!able}>{row.display_name}{able ? "" : " (não faz este serviço)"}</option>;
          })}
        </NativeSelect>
        <span className="text-xs text-muted-foreground">
          {professionals.length
            ? "Aqui aparecem as pessoas da Equipe com perfil de profissional. Funcionário cadastrado só no RH não entra na Agenda."
            : "Nenhum profissional ativo. Cadastre em Equipe (a pessoa precisa de acesso ao sistema, e o plano precisa ter vaga) e marque os serviços que ela faz."}
        </span>
      </label>
      <input type="hidden" name="items" value={extras.length ? JSON.stringify(extras) : ""} />
      <ItemsFields rows={extras} onChange={setExtras} catalog={catalog} professionalId={chosen} />
      <label className={label}>
        Horário
        <input name="startsAt" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className={field} required />
        {warnings.map((text) => (
          <span key={text} role="status" className="text-xs text-amber-700 dark:text-amber-400">⚠ {text}</span>
        ))}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          {extras.length ? "Duração total (min)" : "Duração (min)"}
          <input name="durationMinutes" type="number" min="1" max="1440" inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} placeholder={shownDuration ? String(shownDuration) : ""} className={field} />
        </label>
        <label className={label}>
          {extras.length ? "Preço do 1º serviço (R$)" : "Preço (R$)"}
          <input name="price" inputMode="decimal" disabled={usingPackage} value={price} onChange={(event) => setPrice(event.target.value)} placeholder={usingPackage ? "Pacote" : defaultPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} className={field} />
        </label>
        <p className="col-span-2 -mt-2 text-xs text-muted-foreground">Em branco, vale o cadastrado.</p>
        {extras.length || usingPackage ? (
          <p role="status" className="col-span-2 text-sm">
            Total do atendimento: <strong>{totals.invalid ? "confira preços e quantidades" : totals.total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={cn(label, (!repeat || repeat === "dates") && "col-span-2")}>
          Repetir
          <NativeSelect
            name="repeat"
            value={repeat}
            onChange={(event) => {
              setRepeat(event.target.value);
              if (event.target.value === "dates" && !moreDates.length) setMoreDates([weekAfter(startsAt)]);
            }}
            className={field}
          >
            <option value="">Não repetir</option>
            <option value="weekly">Toda semana</option>
            <option value="biweekly">A cada 2 semanas</option>
            <option value="monthly">Todo mês</option>
            <option value="dates">Escolher datas</option>
          </NativeSelect>
        </label>
        {repeat && repeat !== "dates" ? (
          <label className={label}>
            Quantas vezes
            <input name="times" type="number" min="2" max="12" value={times} onChange={(event) => setTimes(event.target.value)} className={field} required />
          </label>
        ) : null}
        {repeat === "monthly" && Number(startsAt.slice(8, 10)) > 28 ? (
          <p className="col-span-2 text-xs text-muted-foreground">Nos meses que não têm o dia {Number(startsAt.slice(8, 10))}, o horário fica no último dia do mês.</p>
        ) : null}
        {repeat === "dates" ? (
          <div className="col-span-2 grid grid-cols-1 gap-3">
            {moreDates.map((value, index) => (
              <div key={index} className="grid grid-cols-1 gap-1">
                <div className="flex items-end gap-2">
                  <label className={cn(label, "flex-1")}>
                    Data {index + 2}
                    <input name="extraStarts" type="datetime-local" value={value} onChange={(event) => setMoreDates(moreDates.map((row, i) => (i === index ? event.target.value : row)))} className={field} required />
                  </label>
                  {moreDates.length > 1 ? (
                    <Button type="button" variant="outline" size="sm" className="h-10" aria-label={`Remover a data ${index + 2}`} onClick={() => setMoreDates(moreDates.filter((_, i) => i !== index))}>
                      Remover
                    </Button>
                  ) : null}
                </div>
                {(nowLocal ? scheduleWarnings(value, Number(duration) || shownDuration, nowLocal) : []).map((text) => (
                  <span key={text} role="status" className="text-xs text-amber-700 dark:text-amber-400">⚠ {text}</span>
                ))}
              </div>
            ))}
            {/* 12 no total, contando o horário principal */}
            {moreDates.length < 11 ? (
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setMoreDates([...moreDates, weekAfter(moreDates[moreDates.length - 1] || startsAt)])}>
                + Outra data
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <label className={label}>
        Observações
        <textarea name="notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
      </label>
      <SubmitButton state={state} pendingLabel="Agendando..." className="w-fit">Criar agendamento</SubmitButton>
      <FormMessage state={state} />
      {state.code?.startsWith("repeated:") ? (
        <SubmitButton name="confirmRepeated" value={state.code.slice("repeated:".length)} variant="outline" pendingLabel="Agendando..." className="w-fit">
          Criar mesmo assim
        </SubmitButton>
      ) : null}
    </form>
  );
}

function BlockForm({ date, data, defaultStartsAt, defaultProfessionalId, onSuccess }: AppointmentFormProps) {
  const [state, formAction] = useFormState(createProfessionalBlockAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const startsAt = defaultStartsAt ?? date + "T12:00";
  const endsAt = startsAt.slice(0, 11) + String(Math.min(23, Number(startsAt.slice(11, 13)) + 1)).padStart(2, "0") + startsAt.slice(13);

  useEffect(() => {
    if (state.success) onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form action={formAction} onReset={keepInput} className="grid grid-cols-1 gap-4">
      <label className={label}>
        Profissional
        <NativeSelect name="professionalId" defaultValue={defaultProfessionalId ?? data.professionals[0]?.id ?? ""} className={field} required>
          {data.professionals.map((row) => <option key={row.id} value={row.id}>{row.display_name}</option>)}
        </NativeSelect>
      </label>
      <label className={label}>
        Início
        <input name="startsAt" type="datetime-local" defaultValue={startsAt} className={field} required />
      </label>
      <label className={label}>
        Fim
        <input name="endsAt" type="datetime-local" defaultValue={endsAt} className={field} required />
      </label>
      <label className={label}>
        Motivo
        <input name="reason" placeholder="Almoço, folga, compromisso..." className={field} />
      </label>
      <SubmitButton state={state} pendingLabel="Bloqueando..." className="w-fit">Bloquear horário</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
