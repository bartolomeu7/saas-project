"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import type { PurchaseOrderDetail } from "@/lib/purchases/queries";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { formatQuantity } from "@/lib/products/stock-labels";

const initialState: ActionResult = {};

export function PurchaseReceiveForm({
  action,
  order,
  itemLabel = "Produto",
}: {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  order: PurchaseOrderDetail;
  itemLabel?: string;
}) {
  const [state, formAction] = useFormState(action, initialState);
  const keepInput = useKeepInputOnError(state);
  const receivableItems = order.purchase_order_items.filter(
    (item) => item.received_quantity < item.quantity
  );

  const [quantities, setQuantities] = useState<Record<string, string>>(
    Object.fromEntries(
      receivableItems.map((item) => [
        item.id,
        String(Math.round((item.quantity - item.received_quantity) * 1000) / 1000),
      ])
    )
  );

  const payload = JSON.stringify(
    receivableItems
      .map((item) => ({
        purchase_order_item_id: item.id,
        quantity: Number((quantities[item.id] ?? "0").replace(",", ".")),
      }))
      .filter((item) => Number.isFinite(item.quantity) && item.quantity > 0)
  );

  if (!receivableItems.length) return null;

  return (
    <form action={formAction} onReset={keepInput} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="items" value={payload} />

      <div className="overflow-x-auto rounded-lg border">
        <Table className="w-full text-sm">
          <TableHeader>
            <TableRow className="border-b bg-muted/20 text-left">
              <TableHead className="p-3">{itemLabel}</TableHead>
              <TableHead className="p-3">Pedido</TableHead>
              <TableHead className="p-3">Recebido</TableHead>
              <TableHead className="p-3">Saldo</TableHead>
              <TableHead className="p-3">Receber agora</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receivableItems.map((item) => (
              <TableRow key={item.id} className="border-b last:border-0">
                <TableCell className="p-3 font-medium">{item.description}</TableCell>
                <TableCell className="p-3">{formatQuantity(item.quantity)}</TableCell>
                <TableCell className="p-3">{formatQuantity(item.received_quantity)}</TableCell>
                <TableCell className="p-3">{formatQuantity(item.quantity - item.received_quantity)}</TableCell>
                <TableCell className="p-3">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={quantities[item.id] ?? "0"}
                    onChange={(event) =>
                      setQuantities((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="receiveNotes">Observações do recebimento</Label>
        <textarea
          id="receiveNotes"
          name="notes"
          rows={3}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>

      <SubmitButton state={state}
        pendingLabel="Registrando recebimento..."
        className="w-full sm:w-fit"
      >
        Confirmar recebimento
      </SubmitButton>
    </form>
  );
}