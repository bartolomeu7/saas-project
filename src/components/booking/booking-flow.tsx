"use client";

import { useRef, useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { loadBookingSlotsAction, submitBookingRequestAction } from "@/lib/booking/actions";
import type { PublicBookingInfo, PublicSlot } from "@/lib/booking/public";
import { addDaysIso, maskPhone, normalizeBookingPhone, offeredTerms } from "@/lib/booking/validate";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { cn } from "@/lib/utils";

const initialState: ActionResult = {};
const field = "h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base";
const label = "grid gap-1 text-sm";
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dayLabel = (day: string) => day.split("-").reverse().join("/");
const priceLabel = (t: { price: number; variesPrice: boolean }) => `${t.variesPrice ? "a partir de " : ""}${money(t.price)}`;
const durationLabel = (t: { duration_minutes: number; variesDuration: boolean }) => `${t.variesDuration ? "a partir de " : ""}${t.duration_minutes} min`;

/** O caminho do cliente: serviço, profissional, dia, horário livre e os dados. Só envia um PEDIDO; a empresa confirma. */
export function BookingFlow({ slug, info, todayIso, openedAt }: { slug: string; info: PublicBookingInfo; todayIso: string; openedAt: number }) {
  const [state, formAction] = useFormState(submitBookingRequestAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [serviceId, setServiceId] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [day, setDay] = useState("");
  const [slots, setSlots] = useState<PublicSlot[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [chosen, setChosen] = useState<PublicSlot | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const latest = useRef(0);

  const service = info.services.find((row) => row.id === serviceId);
  const professionals = info.professionals.filter((row) => row.service_ids.includes(serviceId));
  const lastDay = addDaysIso(todayIso, info.settings.max_days_ahead);
  const phoneOk = normalizeBookingPhone(phone) !== null;
  // Com horário escolhido o profissional é conhecido: o valor mostrado é o que o agendamento vai usar.
  const who = chosen?.professional_id ?? professionalId;
  const terms = service ? offeredTerms(service.id, service, who ? professionals.filter((row) => row.id === who) : professionals) : null;

  // Cada mudança de serviço, profissional ou dia busca de novo os horários livres (a resposta mais antiga é descartada).
  async function refresh(next: { serviceId: string; professionalId: string; day: string }) {
    setChosen(null);
    if (!next.serviceId || !next.day) {
      setSlots(null);
      return;
    }
    const ticket = ++latest.current;
    setLoading(true);
    const found = await loadBookingSlotsAction(slug, next.serviceId, next.professionalId || null, next.day).catch(() => []);
    if (ticket !== latest.current) return;
    setSlots(found);
    setLoading(false);
  }

  if (state.success && chosen && service) {
    return (
      <section role="status" className="grid gap-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">Pedido enviado!</h2>
        <p className="text-sm">
          {service.name} em {dayLabel(day)} às {chosen.time}{terms ? ` · ${priceLabel(terms)} · ${durationLabel(terms)}` : ""}.
        </p>
        <p className="text-sm text-muted-foreground">
          {info.company.name} vai confirmar pelo WhatsApp {maskPhone(normalizeBookingPhone(phone) ?? "")}. O horário só fica reservado depois da confirmação.
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="passo-servico" className="grid gap-2">
        <h2 id="passo-servico" className="font-semibold">1. Serviço</h2>
        <div className="grid gap-2">
          {info.services.map((row) => {
            const offered = offeredTerms(row.id, row, info.professionals);
            return (
            <button
              key={row.id}
              type="button"
              aria-pressed={serviceId === row.id}
              onClick={() => {
                const next = { serviceId: row.id, professionalId: "", day };
                setServiceId(row.id);
                setProfessionalId("");
                void refresh(next);
              }}
              className={cn("flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left", serviceId === row.id ? "border-primary bg-primary/10" : "hover:bg-muted/40")}
            >
              <span className="min-w-0">
                <span className="block font-medium">{row.name}</span>
                <span className="block text-xs text-muted-foreground">{durationLabel(offered)}</span>
              </span>
              <span className="shrink-0 text-sm">{priceLabel(offered)}</span>
            </button>
            );
          })}
        </div>
      </section>

      {service ? (
        <section aria-labelledby="passo-quando" className="grid gap-3">
          <h2 id="passo-quando" className="font-semibold">2. Quando</h2>
          {professionals.length > 1 ? (
            <label className={label}>
              Profissional
              <NativeSelect
                value={professionalId}
                onChange={(event) => {
                  setProfessionalId(event.target.value);
                  void refresh({ serviceId, professionalId: event.target.value, day });
                }}
                className={field}
              >
                <option value="">Qualquer profissional</option>
                {professionals.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </NativeSelect>
            </label>
          ) : null}
          <label className={label}>
            Dia
            <input
              type="date"
              value={day}
              min={todayIso}
              max={lastDay}
              onChange={(event) => {
                setDay(event.target.value);
                void refresh({ serviceId, professionalId, day: event.target.value });
              }}
              className={field}
            />
          </label>
          {day ? (
            <div className="grid gap-2" aria-live="polite">
              <p className="text-sm text-muted-foreground">Horários livres em {dayLabel(day)}</p>
              {loading ? (
                <p className="text-sm">Procurando horários...</p>
              ) : slots && slots.length ? (
                <div className="grid grid-cols-4 gap-2">
                  {slots.map((slot) => (
                    <button
                      key={slot.starts_at}
                      type="button"
                      aria-pressed={chosen?.starts_at === slot.starts_at}
                      onClick={() => setChosen(slot)}
                      className={cn("h-11 rounded-md border text-sm", chosen?.starts_at === slot.starts_at ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/40")}
                    >
                      {slot.time}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm">Nenhum horário livre neste dia. Tente outro dia.</p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {service && chosen ? (
        <form action={formAction} onReset={keepInput} className="grid gap-3" aria-labelledby="passo-dados">
          <h2 id="passo-dados" className="font-semibold">3. Seus dados</h2>
          {terms ? (
            <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm" aria-live="polite">
              {service.name} em {dayLabel(day)} às {chosen.time}: <strong>{priceLabel(terms)}</strong> · {durationLabel(terms)}
              {professionals.length > 1 ? ` · com ${professionals.find((row) => row.id === chosen.professional_id)?.name ?? "a equipe"}` : ""}
            </p>
          ) : null}
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="serviceId" value={serviceId} />
          <input type="hidden" name="professionalId" value={professionalId} />
          <input type="hidden" name="startsAt" value={chosen.starts_at} />
          <input type="hidden" name="openedAt" value={openedAt} />
          {/* Campo-isca: fora da tela e fora do teclado; quem preenche é robô. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Não preencha
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <label className={label}>
            Nome
            <input name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="name" className={field} required />
          </label>
          <label className={label}>
            WhatsApp (com DDD)
            <input name="whatsapp" type="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" placeholder="(11) 91234-5678" className={field} required />
            {phone && !phoneOk ? <span className="text-xs text-amber-700 dark:text-amber-400">Confira o número: DDD e 8 ou 9 dígitos.</span> : null}
          </label>
          <label className={label}>
            Observação (opcional)
            <textarea name="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={300} className="rounded-md border bg-background px-3 py-2 text-base" />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="consent" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4" required />
            <span>
              Concordo que {info.company.name} use meu nome e meu WhatsApp só para responder a este pedido de horário.{" "}
              <a href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer" className="underline">Política de Privacidade</a>
            </span>
          </label>
          <p className="text-xs text-muted-foreground">
            Isto é um pedido: o horário só fica reservado quando {info.company.name} confirmar. Se pedir para apagar seus dados, fale com a empresa.
          </p>
          <SubmitButton state={state} pendingLabel="Enviando..." className="h-11 w-full">Enviar pedido</SubmitButton>
          <FormMessage state={state} />
        </form>
      ) : null}
    </div>
  );
}
