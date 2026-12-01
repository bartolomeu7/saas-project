"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { sellCustomerPackageAction } from "@/lib/packages/actions";
import { formatCurrency } from "@/lib/format";
import { NativeSelect } from "@/components/ui/native-select";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};
const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm text-foreground";
const label = "grid gap-1 text-xs text-muted-foreground";

const METHODS = [
  { value: "", label: "Cobrar depois (fica a receber)" },
  { value: "pix", label: "Recebi no Pix" },
  { value: "cash", label: "Recebi em dinheiro" },
  { value: "debit", label: "Recebi no débito" },
  { value: "credit", label: "Recebi no crédito" },
  { value: "other", label: "Recebi de outra forma" },
] as const;

export interface SellableModel {
  id: string;
  name: string;
  price: number;
  validity_days: number | null;
  items: { service_name: string; sessions: number }[];
}

/** Vende um pacote ao cliente: venda comum (já paga, se você marcar que recebeu; senão fica a receber). */
export function SellPackageForm({ customerId, models }: { customerId: string; models: SellableModel[] }) {
  const [state, formAction] = useFormState(sellCustomerPackageAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [packageId, setPackageId] = useState("");
  const [price, setPrice] = useState("");
  const [method, setMethod] = useState("");
  const [amount, setAmount] = useState("");
  const model = models.find((row) => row.id === packageId);

  // Vendido: limpa o formulário (ajuste durante a renderização, sem efeito).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.success) {
      setPackageId("");
      setPrice("");
      setMethod("");
      setAmount("");
    }
  }

  return (
    <form action={formAction} onReset={keepInput} className="grid max-w-xl gap-3 rounded-lg border bg-card/40 p-4">
      <h3 className="font-medium">Vender um pacote</h3>
      <input type="hidden" name="customerId" value={customerId} />
      <label className={label}>
        Pacote
        <NativeSelect name="packageId" value={packageId} onChange={(event) => { setPackageId(event.target.value); setPrice(""); }} className={field} required>
          <option value="">Selecione...</option>
          {models.map((row) => (
            <option key={row.id} value={row.id}>{row.name} — {formatCurrency(row.price)}</option>
          ))}
        </NativeSelect>
      </label>
      {model ? (
        <p className="text-sm text-muted-foreground">
          {model.items.map((item) => `${item.sessions}× ${item.service_name}`).join(" + ")} · {model.validity_days ? `validade de ${model.validity_days} dias` : "sem validade"}
        </p>
      ) : null}
      <label className={label}>
        Preço combinado (R$)
        <input name="price" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder={model ? model.price.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "Do pacote"} className={field} />
        <span>Em branco, vale o preço do pacote.</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
        <label className={label}>
          Recebimento
          <NativeSelect name="method" value={method} onChange={(event) => setMethod(event.target.value)} className={field}>
            {METHODS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </NativeSelect>
        </label>
        <label className={label}>
          Valor recebido
          <input name="amount" inputMode="decimal" value={method ? amount : ""} onChange={(event) => setAmount(event.target.value)} disabled={!method} placeholder={method ? "Tudo" : "—"} className={`${field} disabled:opacity-50`} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Gera uma venda do pacote{method ? " e registra o recebimento (entra no caixa aberto e no financeiro)" : " que fica a receber (aparece em Contas a receber)"}. A comissão sai das sessões feitas.
      </p>
      <SubmitButton state={state} pendingLabel="Vendendo..." className="w-fit">Vender pacote</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
