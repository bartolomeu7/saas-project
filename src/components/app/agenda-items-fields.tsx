"use client";

import { itemDefaults, MAX_ITEMS, type ItemCatalog, type ItemRow } from "@/lib/agenda/items";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";

const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const money = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

export const emptyItemRow = (): ItemRow => ({ key: "", quantity: "1", price: "" });

type Catalog = Omit<ItemCatalog, "products"> & { products: (ItemCatalog["products"][number] & { stock_quantity?: number; tracks_stock?: boolean })[] };

/** Linhas de serviços e produtos de um atendimento: escolher, quantidade, preço e remover. */
export function ItemsFields({
  rows,
  onChange,
  catalog,
  professionalId,
  addLabel = "+ Adicionar item",
}: {
  rows: ItemRow[];
  onChange: (rows: ItemRow[]) => void;
  catalog: Catalog;
  professionalId: string;
  addLabel?: string;
}) {
  const does = (serviceId: string) => !professionalId || catalog.links.some((link) => link.professional_id === professionalId && link.service_id === serviceId);
  const change = (index: number, patch: Partial<ItemRow>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <div className="grid grid-cols-1 gap-3">
      {rows.map((row, index) => {
        const [type, id] = row.key.split(":");
        // o que já está no atendimento continua listado mesmo que tenha sido desativado
        const missing = row.key && !(type === "service" ? catalog.services : catalog.products).some((item) => item.id === id);
        return (
          <fieldset key={index} className="grid grid-cols-[1fr_1fr] gap-2 rounded-md border p-2">
            <legend className="px-1 text-xs text-muted-foreground">Item {index + 1}{row.credit ? " · sessão do pacote (já paga)" : ""}</legend>
            <NativeSelect aria-label={`Item ${index + 1}`} disabled={Boolean(row.credit)} value={row.key} onChange={(event) => change(index, { key: event.target.value, price: "" })} className={`${field} col-span-2`}>
              <option value="">Selecione...</option>
              {missing ? <option value={row.key}>Item desativado (mantido)</option> : null}
              <optgroup label="Serviços">
                {catalog.services.map((item) => (
                  <option key={item.id} value={`service:${item.id}`} disabled={!does(item.id)}>
                    {item.name}{does(item.id) ? "" : " (o profissional não faz)"}
                  </option>
                ))}
              </optgroup>
              {catalog.products.length ? (
                <optgroup label="Produtos">
                  {catalog.products.map((item) => (
                    <option key={item.id} value={`product:${item.id}`}>
                      {item.name}{item.stock_quantity === undefined || item.tracks_stock === false ? "" : ` (estoque ${Number(item.stock_quantity).toLocaleString("pt-BR")})`}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </NativeSelect>
            <label className="grid gap-1 text-xs text-muted-foreground">
              Quantidade
              <input inputMode="decimal" disabled={Boolean(row.credit)} value={row.quantity} onChange={(event) => change(index, { quantity: event.target.value })} className={`${field} text-foreground`} />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              Preço unitário (R$)
              <input inputMode="decimal" disabled={Boolean(row.credit)} value={row.price} onChange={(event) => change(index, { price: event.target.value })} placeholder={row.credit ? "Pacote" : row.key ? money(itemDefaults(row.key, professionalId, catalog).price) : ""} className={`${field} text-foreground`} />
            </label>
            <Button type="button" variant="outline" size="sm" className="col-span-2 w-fit" onClick={() => onChange(rows.filter((_, i) => i !== index))}>
              Remover item {index + 1}
            </Button>
          </fieldset>
        );
      })}
      {rows.length < MAX_ITEMS ? (
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => onChange([...rows, emptyItemRow()])}>
          {addLabel}
        </Button>
      ) : null}
    </div>
  );
}
