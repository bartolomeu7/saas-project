"use client";

import { useRef, useState } from "react";
import { useFormState } from "react-dom";
import { Trash2 } from "lucide-react";
import type { ActionResult } from "@/lib/auth/actions";
import { saveCatalogSettingsAction } from "@/lib/catalog/staff-actions";
import type { CatalogSettings } from "@/lib/catalog/queries";
import { EMPTY_WEEK, WEEK_ORDER, WEEKDAYS, type HoursDay } from "@/lib/catalog/hours";
import { catalogBackground, CATALOG_BACKGROUNDS, PAYMENT_METHODS } from "@/lib/catalog/order";
import { catalogStyle, CATALOG_STYLES, swatchBackground } from "@/lib/catalog/styles";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { toastOnSuccess } from "@/lib/toast-on-success";

const initialState: ActionResult = {};
const save = toastOnSuccess(saveCatalogSettingsAction);
const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const timeField = "h-10 w-28 rounded-md border bg-background px-3 text-sm";
const label = "grid gap-1 text-xs text-muted-foreground";
const decimal = (value: number) => value.toFixed(2).replace(".", ",");
const DEFAULT_DAY = { open: "08:00", close: "18:00" };

export type CatalogSettingsValues = Omit<CatalogSettings, "updated_at">;

/** Liga o catálogo público, define o endereço, o WhatsApp e a taxa de entrega. A página remonta o formulário (key) ao salvar. */
export function CatalogSettingsForm({ values, niche, companyAddress }: { values: CatalogSettingsValues; niche: string | null; companyAddress: string | null }) {
  const [state, formAction] = useFormState(save, initialState);
  const keepInput = useKeepInputOnError(state);
  const [feeType, setFeeType] = useState(values.delivery_fee_type);
  const nextKey = useRef(values.neighborhoods.length);
  const [rows, setRows] = useState(() => values.neighborhoods.map((row, key) => ({ key, name: row.name, fee: decimal(row.fee) })));
  // horário: 7 dias (domingo = 0); vai para o servidor num campo só, vazio = sem horário
  const [hoursOn, setHoursOn] = useState(Boolean(values.hours));
  const [week, setWeek] = useState<HoursDay[]>(values.hours ?? EMPTY_WEEK);
  const setDay = (day: number, next: HoursDay) => setWeek((current) => current.map((entry, index) => (index === day ? next : entry)));
  // ligar o horário sem nenhum dia marcado não serviria: já vem segunda a sábado, para a loja só ajustar
  const toggleHours = (on: boolean) => {
    setHoursOn(on);
    if (on && !week.some(Boolean)) setWeek((current) => current.map((_, day) => (day === 0 ? null : { ...DEFAULT_DAY })));
  };
  const repeatFirstDay = () => setWeek((current) => {
    const base = current[1] ?? current.find(Boolean) ?? DEFAULT_DAY;
    return current.map(() => ({ ...base }));
  });

  return (
    <form action={formAction} onReset={keepInput} className="grid max-w-xl gap-5 [overflow-wrap:anywhere]">
      <label className="flex items-start gap-3 rounded-lg border p-3">
        <input type="checkbox" name="enabled" defaultChecked={values.enabled} className="mt-1 h-4 w-4" />
        <span className="grid gap-0.5 text-sm">
          <span className="font-medium">Catálogo público ligado</span>
          <span className="text-xs text-muted-foreground">Desligado, o endereço mostra &ldquo;catálogo indisponível&rdquo;.</span>
        </span>
      </label>

      <label className={label}>
        Endereço do catálogo (letras minúsculas, números e hífen)
        <span className="flex items-center gap-1">
          <span className="shrink-0 text-sm">/loja/</span>
          <input name="slug" defaultValue={values.slug} required minLength={3} maxLength={60} autoCapitalize="none" spellCheck={false} className={field} />
        </span>
      </label>

      <label className={label}>
        WhatsApp que recebe os pedidos (com DDD)
        <input name="whatsapp" inputMode="tel" defaultValue={values.whatsapp?.replace(/^55/, "") ?? ""} maxLength={20} className={field} />
      </label>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Taxa de entrega</legend>
        <NativeSelect name="feeType" aria-label="Tipo de taxa de entrega" value={feeType} onChange={(event) => setFeeType(event.target.value as CatalogSettings["delivery_fee_type"])} className={field}>
          <option value="disabled">Desativada</option>
          <option value="fixed">Fixa</option>
          <option value="by_neighborhood">Por bairro</option>
        </NativeSelect>

        {feeType === "fixed" ? (
          <label className={label}>
            Valor da taxa (R$)
            <input name="feeValue" inputMode="decimal" defaultValue={decimal(values.delivery_fee_value)} maxLength={10} className={field} />
          </label>
        ) : null}

        {/* escondida (e não removida) para a lista não se perder ao alternar o tipo */}
        <div className={feeType === "by_neighborhood" ? "grid gap-2" : "hidden"}>
          {rows.map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <input name="neighborhoodName" defaultValue={row.name} placeholder="Bairro" aria-label="Nome do bairro" maxLength={80} className={field} />
              <input name="neighborhoodFee" defaultValue={row.fee} placeholder="R$" aria-label="Taxa do bairro em reais" inputMode="decimal" maxLength={10} className={`${field} max-w-24`} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${row.name || "bairro"}`} onClick={() => setRows((current) => current.filter((other) => other.key !== row.key))}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows((current) => [...current, { key: nextKey.current++, name: "", fee: "" }])}>
            Adicionar bairro
          </Button>
        </div>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Horário de funcionamento</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hoursOn} onChange={(event) => toggleHours(event.target.checked)} className="h-4 w-4" />
          Mostrar se a loja está aberta e só receber pedidos no horário
        </label>
        <input type="hidden" name="hours" value={hoursOn ? JSON.stringify(week) : ""} />
        <div className={hoursOn ? "grid gap-2" : "hidden"}>
          {WEEK_ORDER.map((day) => {
            const entry = week[day];
            const name = WEEKDAYS[day];
            return (
              <div key={day} className="flex flex-wrap items-center gap-2">
                <label className="flex w-28 items-center gap-2 text-sm capitalize">
                  <input type="checkbox" checked={Boolean(entry)} onChange={(event) => setDay(day, event.target.checked ? { ...DEFAULT_DAY } : null)} className="h-4 w-4" />
                  {name}
                </label>
                {entry ? (
                  <>
                    <input type="time" required={hoursOn} aria-label={`Abertura de ${name}`} value={entry.open} onChange={(event) => setDay(day, { ...entry, open: event.target.value })} className={timeField} />
                    <span className="text-xs text-muted-foreground">às</span>
                    <input type="time" required={hoursOn} aria-label={`Fechamento de ${name}`} value={entry.close} onChange={(event) => setDay(day, { ...entry, close: event.target.value })} className={timeField} />
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">Fechado</span>
                )}
              </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={repeatFirstDay}>
            Repetir o horário de segunda em todos os dias
          </Button>
          <p className="text-xs text-muted-foreground">Abre às 18:00 e fecha às 02:00? Vale até a madrugada do dia seguinte. O horário é o de Brasília.</p>
        </div>
        <label className={`items-start gap-2 text-sm ${hoursOn ? "flex" : "hidden"}`}>
          <input type="checkbox" name="acceptClosed" defaultChecked={values.accept_when_closed} className="mt-1 h-4 w-4" />
          <span>
            Receber pedidos mesmo fechada
            <span className="block text-xs text-muted-foreground">O cliente vê que a loja está fechada, mas pode enviar o pedido para você atender quando abrir.</span>
          </span>
        </label>
      </fieldset>

      <label className={label}>
        Pedido mínimo (R$): 0 = sem mínimo
        <input name="minOrder" inputMode="decimal" defaultValue={decimal(values.min_order)} maxLength={10} className={field} />
        <span>Conta só os itens, sem a taxa de entrega.</span>
      </label>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Formas de pagamento aceitas</legend>
        {PAYMENT_METHODS.map((method) => (
          <label key={method.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="payment" value={method.id} defaultChecked={values.payment_methods.includes(method.id)} className="h-4 w-4" />
            {method.label}
          </label>
        ))}
        <p className="text-xs text-muted-foreground">O pagamento é feito direto à empresa; o site não cobra nada.</p>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">Sobre a loja</legend>
        <div role="group" aria-labelledby="catalog-eta" className="grid gap-1">
          <span id="catalog-eta" className="text-xs text-muted-foreground">Tempo estimado do pedido, em minutos (deixe vazio para não mostrar)</span>
          <div className="flex items-center gap-2 text-sm">
            <input name="etaMin" inputMode="numeric" aria-label="Tempo mínimo, em minutos" placeholder="30" defaultValue={values.eta_min ?? ""} maxLength={3} className={`${field} max-w-20`} />
            a
            <input name="etaMax" inputMode="numeric" aria-label="Tempo máximo, em minutos" placeholder="45" defaultValue={values.eta_max ?? ""} maxLength={3} className={`${field} max-w-20`} />
            min
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="showAddress" defaultChecked={values.show_address && Boolean(companyAddress)} disabled={!companyAddress} className="mt-1 h-4 w-4" />
          <span>
            Mostrar o endereço da empresa no catálogo
            <span className="block text-xs text-muted-foreground">{companyAddress ? `Aparece assim: ${companyAddress}` : "Cadastre a rua e a cidade em Configurações › Empresa para poder mostrar."}</span>
          </span>
        </label>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Estilo da loja</legend>
        <p className="text-xs text-muted-foreground">Muda as cores de destaque e a capa do catálogo. &ldquo;Automático&rdquo; usa o estilo do seu ramo.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="flex items-center gap-2 rounded-lg border p-2 text-sm">
            <input type="radio" name="style" value="" defaultChecked={!values.style} className="h-4 w-4 shrink-0" />
            Automático ({catalogStyle(null, niche).label})
          </label>
          {CATALOG_STYLES.map((style) => (
            <label key={style.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
              <input type="radio" name="style" value={style.id} defaultChecked={values.style === style.id} className="h-4 w-4 shrink-0" />
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-sm" style={{ background: swatchBackground(style) }}>
                {style.emoji}
              </span>
              {style.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Cor de fundo do catálogo</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATALOG_BACKGROUNDS.map((option) => (
            <label key={option.label} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
              <input type="radio" name="background" value={option.hex} defaultChecked={catalogBackground(values.background_color) === option} className="h-4 w-4 shrink-0" />
              <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded border" style={{ backgroundColor: `hsl(${option.hsl})` }} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <FormMessage state={state} />
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-full sm:w-fit">
        Salvar catálogo
      </SubmitButton>
    </form>
  );
}
