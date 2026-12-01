"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { saveServicePackageAction } from "@/lib/packages/actions";
import { listPrice, MAX_PACKAGE_ITEMS } from "@/lib/packages/parse";
import { parseMoneyInput } from "@/lib/parse-money";
import { formatCurrency } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};
const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const label = "grid gap-1 text-xs text-muted-foreground";

export interface PackageFormModel {
  id: string;
  name: string;
  price: number;
  validity_days: number | null;
  status: "active" | "inactive";
  items: { service_id: string; sessions: number }[];
}

interface Row {
  service_id: string;
  sessions: string;
}

/** Cria ou edita um modelo de pacote: nome, serviços com o número de sessões, preço total e validade. */
export function PackageForm({ services, model }: { services: { id: string; name: string; sale_price: number }[]; model?: PackageFormModel }) {
  const [state, formAction] = useFormState(saveServicePackageAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [name, setName] = useState(model?.name ?? "");
  const [price, setPrice] = useState(model ? String(model.price).replace(".", ",") : "");
  const [days, setDays] = useState(model?.validity_days ? String(model.validity_days) : "");
  const [status, setStatus] = useState(model?.status ?? "active");
  const [rows, setRows] = useState<Row[]>(() =>
    model?.items.length ? model.items.map((item) => ({ service_id: item.service_id, sessions: String(item.sessions) })) : [{ service_id: "", sessions: "1" }]
  );

  // Pacote novo: limpa o formulário depois de salvar (ajuste durante a renderização, sem efeito). Edição mantém o que foi salvo.
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.success && !model) {
      setName("");
      setPrice("");
      setDays("");
      setRows([{ service_id: "", sessions: "1" }]);
    }
  }

  const table = listPrice(
    rows.flatMap((row) => {
      const service = services.find((item) => item.id === row.service_id);
      const sessions = Number(row.sessions);
      return service && Number.isInteger(sessions) && sessions > 0 ? [{ sessions, sale_price: Number(service.sale_price) }] : [];
    })
  );
  const typed = parseMoneyInput(price);
  const change = (index: number, patch: Partial<Row>) => setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3">
      {model ? <input type="hidden" name="id" value={model.id} /> : null}
      <input type="hidden" name="items" value={JSON.stringify(rows)} />
      <label className={label}>
        Nome do pacote
        <input name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Ex.: Pacote 4 sessões" className={`${field} text-foreground`} required />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Preço do pacote (R$)
          <input name="price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className={`${field} text-foreground`} required />
        </label>
        <label className={label}>
          Validade (dias)
          <input name="validityDays" type="number" min="1" max="3650" inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} placeholder="Sem validade" className={`${field} text-foreground`} />
        </label>
      </div>
      {model ? (
        <label className={label}>
          Situação
          <NativeSelect name="status" value={status} onChange={(event) => setStatus(event.target.value === "inactive" ? "inactive" : "active")} className={`${field} text-foreground`}>
            <option value="active">Ativo (pode ser vendido)</option>
            <option value="inactive">Inativo (não aparece para vender)</option>
          </NativeSelect>
        </label>
      ) : null}

      <div className="grid gap-2">
        {rows.map((row, index) => (
          <fieldset key={index} className="grid grid-cols-[minmax(0,1fr)_88px] gap-2 rounded-md border p-2">
            <legend className="px-1 text-xs text-muted-foreground">Serviço {index + 1}</legend>
            <NativeSelect aria-label={`Serviço ${index + 1}`} value={row.service_id} onChange={(event) => change(index, { service_id: event.target.value })} className={`${field} text-foreground`}>
              <option value="">Selecione...</option>
              {services.map((service) => (
                <option key={service.id} value={service.id} disabled={rows.some((other, i) => i !== index && other.service_id === service.id)}>
                  {service.name}
                </option>
              ))}
            </NativeSelect>
            <label className={label}>
              <span className="sr-only">Sessões do serviço {index + 1}</span>
              <input aria-label={`Sessões do serviço ${index + 1}`} inputMode="numeric" value={row.sessions} onChange={(event) => change(index, { sessions: event.target.value })} placeholder="Sessões" className={`${field} text-foreground`} />
            </label>
            {rows.length > 1 ? (
              <Button type="button" variant="outline" size="sm" className="col-span-2 w-fit" onClick={() => setRows(rows.filter((_, i) => i !== index))}>
                Remover serviço {index + 1}
              </Button>
            ) : null}
          </fieldset>
        ))}
        {rows.length < MAX_PACKAGE_ITEMS ? (
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setRows([...rows, { service_id: "", sessions: "1" }])}>
            + Adicionar serviço
          </Button>
        ) : null}
      </div>

      {table > 0 ? (
        <p className="text-xs text-muted-foreground">
          Sessões avulsas custariam {formatCurrency(table)} na tabela
          {typed !== null && typed >= 0 ? (typed < table ? ` (o cliente economiza ${formatCurrency(Math.round((table - typed) * 100) / 100)})` : " (o pacote não tem desconto)") : ""}.
        </p>
      ) : null}
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-fit">{model ? "Salvar pacote" : "Criar pacote"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
