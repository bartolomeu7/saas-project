"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { adjustStockAction } from "@/lib/products/actions";
import type { ActionResult } from "@/lib/auth/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { formatQuantity } from "@/lib/products/stock-labels";
import { CategorySuggestions } from "@/components/app/category-suggestions";

const REASONS = ["Contagem do dia", "Quebra ou perda", "Produto vencido", "Furto ou extravio", "Correção de cadastro"];

const initialState: ActionResult = {};

export function StockAdjustForm({
  productId,
  currentStock,
  unit,
}: {
  productId: string;
  currentStock: number;
  unit: string;
}) {
  const action = adjustStockAction.bind(null, productId);
  const [state, formAction] = useFormState(action, initialState);
  const keepInput = useKeepInputOnError(state);
  const [reason, setReason] = useState("");

  return (
    <form action={formAction} onReset={keepInput} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <p className="text-xs text-muted-foreground">
        Estoque atual: {formatQuantity(currentStock)} {unit}
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="newQuantity">Novo estoque</Label>
        <Input
          id="newQuantity"
          name="newQuantity"
          type="number"
          step="0.001"
          min="0"
          defaultValue={currentStock}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">Motivo do ajuste</Label>
        <CategorySuggestions items={REASONS} onPick={setReason} label="Motivos comuns (clique para usar, ou escreva o seu):" />
        <Input
          id="reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ex: contagem de inventário, perda, correção"
          maxLength={200}
          required
        />
      </div>
      <SubmitButton state={state} pendingLabel="Ajustando..." className="w-full sm:w-fit">
        Ajustar estoque
      </SubmitButton>
    </form>
  );
}
