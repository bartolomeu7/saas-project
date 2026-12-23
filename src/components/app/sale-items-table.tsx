"use client";

import { useState, useTransition } from "react";
import { updateSaleItemAction, removeSaleItemAction } from "@/lib/sales/actions";
import { Input } from "@/components/ui/input";
import type { SaleItem } from "@/types/sale";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { formatQuantity } from "@/lib/products/stock-labels";

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function SaleItemsTable({
  saleId,
  items,
  editable,
}: {
  saleId: string;
  items: SaleItem[];
  editable: boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        Nenhum item adicionado ainda.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table className="w-full text-sm sm:min-w-[640px]">
        <TableHeader className="bg-secondary/50 text-left text-xs uppercase text-muted-foreground">
          <TableRow>
            <TableHead className="px-2 py-3 font-medium sm:px-4">Item</TableHead>
            <TableHead className="px-2 py-3 font-medium sm:px-4">Qtd.</TableHead>
            <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">Preço unit.</TableHead>
            <TableHead className="px-2 py-3 font-medium sm:px-4">Desconto</TableHead>
            <TableHead className={`px-4 py-3 font-medium ${editable ? "hidden sm:table-cell" : ""}`}>Total</TableHead>
            {editable && <TableHead className="hidden px-4 py-3 font-medium sm:table-cell">Ações</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) =>
            editable ? (
              // a chave leva quantidade e desconto do servidor: se mudarem por fora (mesmo código lido de novo), a linha recomeça com o valor certo
              <EditableSaleItemRow key={`${item.id}:${item.quantity}:${item.discount_amount}:${item.note ?? ""}`} saleId={saleId} item={item} />
            ) : (
              <ReadOnlySaleItemRow key={item.id} item={item} />
            )
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function ReadOnlySaleItemRow({ item }: { item: SaleItem }) {
  return (
    <TableRow>
      <TableCell className="px-2 py-3 text-foreground sm:px-4">
        {item.description}
        {item.note && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Obs.: {item.note}</p>}
      </TableCell>
      <TableCell className="px-2 py-3 text-muted-foreground sm:px-4">{formatQuantity(item.quantity)}</TableCell>
      <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{formatMoney(item.unit_price)}</TableCell>
      <TableCell className="px-2 py-3 text-muted-foreground sm:px-4">{formatMoney(item.discount_amount)}</TableCell>
      <TableCell className="px-4 py-3 text-foreground">{formatMoney(item.total_amount)}</TableCell>
    </TableRow>
  );
}

function EditableSaleItemRow({ saleId, item }: { saleId: string; item: SaleItem }) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [discount, setDiscount] = useState(String(item.discount_amount));
  const [note, setNote] = useState(item.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const [isRemoving, startRemoving] = useTransition();

  const dirty = Number(quantity) !== Number(item.quantity) || Number(discount || 0) !== Number(item.discount_amount) || note.trim() !== (item.note ?? "");

  function handleSave() {
    setError(null);
    startSaving(async () => {
      const formData = new FormData();
      formData.set("quantity", quantity);
      formData.set("discountAmount", discount || "0");
      formData.set("note", note);
      const result = await updateSaleItemAction(saleId, item.id, {}, formData);
      if (result?.error) {
        setError(result.error);
      }
    });
  }

  // Enter nos campos de quantidade/desconto salva a linha (antes só o link "Salvar" funcionava).
  function handleEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && dirty && !isSaving) {
      event.preventDefault();
      handleSave();
    }
  }

  // Sair do campo com valor mudado também salva: o "Salvar" à parte era fácil de esquecer.
  function handleBlur() {
    if (dirty && !isSaving && Number(quantity) > 0) handleSave();
  }

  function handleRemove() {
    setError(null);
    startRemoving(async () => {
      const result = await removeSaleItemAction(saleId, item.id);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  const actions = (
    <div className="flex flex-col items-start gap-2">
      {dirty && (
        <button
          type="button"
          disabled={isSaving}
          onClick={handleSave}
          className="text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          Salvar
        </button>
      )}
      <ConfirmDialog
        title={`Remover "${item.description}" da venda?`}
        confirmLabel="Remover"
        destructive
        onConfirm={handleRemove}
        trigger={
          <button
            type="button"
            disabled={isRemoving}
            className="text-xs font-medium text-destructive underline-offset-4 hover:underline disabled:opacity-50"
          >
            Remover
          </button>
        }
      />
    </div>
  );

  return (
    <TableRow>
      <TableCell className="px-2 py-3 text-foreground sm:min-w-[9rem] sm:px-4">
        {item.description}
        <Input
          value={note}
          maxLength={120}
          placeholder="Observação (ex.: sem cebola)"
          data-unsaved={note.trim() !== (item.note ?? "") || undefined}
          aria-label={`Observação de ${item.description}`}
          onChange={(event) => {
            setNote(event.target.value);
            setError(null);
          }}
          onKeyDown={handleEnter}
          onBlur={handleBlur}
          className="mt-1 h-8 text-xs"
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
        {/* no celular o total e as ações vêm aqui: em colunas ficavam fora da tela */}
        <div className="mt-1 flex flex-col gap-1 sm:hidden">
          <span className="text-xs text-muted-foreground">Total {formatMoney(item.total_amount)}</span>
          {actions}
        </div>
      </TableCell>
      <TableCell className="px-2 py-3 sm:px-4">
        <Input
          type="number"
          step="0.001"
          min="0.001"
          value={quantity}
          data-unsaved={Number(quantity) !== Number(item.quantity) || undefined}
          onFocus={(event) => event.target.select()}
          aria-label={`Quantidade de ${item.description}`}
          onChange={(event) => {
            setQuantity(event.target.value);
            setError(null);
          }}
          onKeyDown={handleEnter}
          onBlur={handleBlur}
          className="h-8 w-16 sm:w-24"
        />
      </TableCell>
      <TableCell className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{formatMoney(item.unit_price)}</TableCell>
      <TableCell className="px-2 py-3 sm:px-4">
        <Input
          type="number"
          step="0.01"
          min="0"
          value={discount}
          data-unsaved={Number(discount || 0) !== Number(item.discount_amount) || undefined}
          onFocus={(event) => event.target.select()}
          aria-label={`Desconto em reais de ${item.description}`}
          onChange={(event) => {
            setDiscount(event.target.value);
            setError(null);
          }}
          onKeyDown={handleEnter}
          onBlur={handleBlur}
          className="h-8 w-20 sm:w-24"
        />
      </TableCell>
      <TableCell className="hidden px-4 py-3 text-foreground sm:table-cell">{formatMoney(item.total_amount)}</TableCell>
      <TableCell className="hidden px-4 py-3 sm:table-cell">
        {actions}
      </TableCell>
    </TableRow>
  );
}
