"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import {
  createCostCenterAction,
  createFinancialCategoryAction,
  createFinancialEntryAction,
  payAccountsPayableAction,
  receiveSalePaymentAction,
} from "@/lib/finance/actions";
import type { CostCenter, FinancialCategory } from "@/types/finance";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { NativeSelect } from "@/components/ui/native-select";
import { todayDateSaoPaulo } from "@/lib/timezone";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

const paymentLabels: Record<string, string> = {
  cash: "Dinheiro",
  pix: "Pix",
  debit: "Débito",
  credit: "Crédito",
  other: "Outro",
};

function today() {
  return todayDateSaoPaulo();
}

export function AccountsPayablePaymentForm({
  payableId,
  balance,
}: {
  payableId: string;
  balance: number;
}) {
  const [state, formAction] = useFormState(payAccountsPayableAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-2 sm:grid-cols-[120px_130px_110px_auto]">
      <input type="hidden" name="payableId" value={payableId} />
      <input
        name="amount"
        defaultValue={balance.toFixed(2)}
        inputMode="decimal"
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Valor do pagamento"
      />
      <NativeSelect
        name="method"
        defaultValue="pix"
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Forma de pagamento"
      >
        {Object.entries(paymentLabels).map(([key, label]) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </NativeSelect>
      <input
        name="paymentDate"
        type="date"
        defaultValue={today()}
        max={today()}
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Data do pagamento"
      />
      <SubmitButton state={state} pendingLabel="Baixando..." className="w-auto">
        Baixar
      </SubmitButton>
      <div className="sm:col-span-4"><FormMessage state={state} /></div>
    </form>
  );
}

export function SalePaymentForm({
  saleId,
  balance,
}: {
  saleId: string;
  balance: number;
}) {
  const [state, formAction] = useFormState(receiveSalePaymentAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-2 sm:grid-cols-[120px_120px_auto]">
      <input type="hidden" name="saleId" value={saleId} />
      <input
        name="amount"
        defaultValue={balance.toFixed(2)}
        inputMode="decimal"
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Valor recebido"
      />
      <NativeSelect
        name="method"
        defaultValue="pix"
        className="h-9 rounded-md border bg-background px-2 text-sm"
        aria-label="Forma de recebimento"
      >
        {Object.entries(paymentLabels).map(([key, label]) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </NativeSelect>
      <SubmitButton state={state} pendingLabel="Recebendo..." className="w-auto">
        Receber
      </SubmitButton>
      <div className="sm:col-span-3"><FormMessage state={state} /></div>
    </form>
  );
}

export function FinancialEntryForm({
  categories,
  costCenters,
}: {
  categories: FinancialCategory[];
  costCenters: CostCenter[];
}) {
  const [state, formAction] = useFormState(createFinancialEntryAction, initialState);
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  // Campos controlados: trocar o tipo não pode devolver a forma de pagamento para Pix nem apagar o que foi digitado, e o
  // "limpar" automático do React (que também roda quando o servidor responde erro) é cancelado; a limpeza é a do efeito abaixo.
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [occurredOn, setOccurredOn] = useState(today);
  const [method, setMethod] = useState("pix");
  const [categoryId, setCategoryId] = useState("");
  const [costCenterId, setCostCenterId] = useState("");
  const [notes, setNotes] = useState("");
  // O aviso de uma tentativa anterior sai da tela assim que a pessoa mexe em qualquer campo (não fica um erro velho ao lado de dados já corrigidos).
  const [edited, setEdited] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- novo resultado do servidor: o aviso volta a valer
  useEffect(() => setEdited(false), [state]);

  useEffect(() => {
    if (!state.success) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpeza após o sucesso do servidor
    setAmount("");
    setDescription("");
    setNotes("");
    setOccurredOn(today());
  }, [state]);

  const availableCategories = categories.filter((category) => category.kind === direction);
  // A categoria vale só para o tipo escolhido: ao trocar o tipo, segue a primeira do novo tipo.
  const category = availableCategories.some((item) => item.id === categoryId) ? categoryId : (availableCategories[0]?.id ?? "");
  const costCenter = costCenters.some((item) => item.id === costCenterId) ? costCenterId : (costCenters[0]?.id ?? "");

  return (
    <form
      action={formAction}
      onReset={(event: FormEvent<HTMLFormElement>) => event.preventDefault()}
      onChange={() => setEdited(true)}
      className="mt-5 grid gap-4"
    >
      <FormMessage state={edited && state.error ? {} : state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Tipo
          <NativeSelect
            name="direction"
            value={direction}
            onChange={(event) => setDirection(event.target.value as "income" | "expense")}
            className="h-10 rounded-md border bg-background px-3"
          >
            <option value="expense">Despesa</option>
            <option value="income">Receita</option>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Valor
          <input
            name="amount"
            required
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="h-10 rounded-md border bg-background px-3"
          />
        </label>
      </div>

      <label className="grid gap-1 text-sm">
        Descrição
        <input
          name="description"
          required
          placeholder="Ex.: energia elétrica"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="h-10 rounded-md border bg-background px-3"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-sm">
          Data
          <input
            name="occurredOn"
            type="date"
            value={occurredOn}
            onChange={(event) => setOccurredOn(event.target.value)}
            className="h-10 rounded-md border bg-background px-3"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Forma
          <NativeSelect name="method" value={method} onChange={(event) => setMethod(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {Object.entries(paymentLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">
          Categoria
          <NativeSelect name="categoryId" value={category} onChange={(event) => setCategoryId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {availableCategories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </NativeSelect>
        </label>
      </div>

      <label className="grid gap-1 text-sm">
        Centro de custo
        <NativeSelect name="costCenterId" value={costCenter} onChange={(event) => setCostCenterId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
          {costCenters.map((center) => (
            <option key={center.id} value={center.id}>{center.name}</option>
          ))}
        </NativeSelect>
      </label>

      <label className="grid gap-1 text-sm">
        Observação
        <textarea name="notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} className="rounded-md border bg-background px-3 py-2" />
      </label>

      <SubmitButton state={state} pendingLabel="Registrando..." className="w-full sm:w-fit">
        Registrar lançamento
      </SubmitButton>
    </form>
  );
}

export function FinancialCategoryForm() {
  const [state, formAction] = useFormState(createFinancialCategoryAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="mt-5 grid gap-3 sm:grid-cols-[1fr_150px_auto]">
      <input
        name="name"
        placeholder="Nova categoria"
        className="h-10 rounded-md border bg-background px-3"
        required
      />
      <NativeSelect name="kind" defaultValue="expense" className="h-10 rounded-md border bg-background px-3">
        <option value="expense">Despesa</option>
        <option value="income">Receita</option>
      </NativeSelect>
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-auto">
        Adicionar
      </SubmitButton>
      <div className="sm:col-span-3"><FormMessage state={state} /></div>
    </form>
  );
}

export function CostCenterForm() {
  const [state, formAction] = useFormState(createCostCenterAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="mt-5 grid gap-2 sm:flex">
      <input
        name="name"
        placeholder="Novo centro de custo"
        className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3"
        required
      />
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-auto">
        Adicionar
      </SubmitButton>
      <div className="sm:min-w-40"><FormMessage state={state} /></div>
    </form>
  );
}
