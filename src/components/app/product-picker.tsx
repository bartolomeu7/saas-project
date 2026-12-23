"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { searchProductsAction, addSaleItemAction, listAddonsAction } from "@/lib/sales/actions";
import { Input } from "@/components/ui/input";
import type { AddonPick, ProductPick } from "@/types/sale";
import { formatQuantity } from "@/lib/products/stock-labels";

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Busca de produto por nome/SKU/código de barras.
 *
 * Dois modos:
 * - "sale" (padrão, comportamento original) — mostra quantidade e
 *   "Adicionar", que insere um item na venda `saleId` via
 *   addSaleItemAction.
 * - "select" — usado fora de Vendas (ex.: multiplicadores de
 *   fidelidade) para só escolher um produto, sem quantidade/estoque:
 *   chama `onSelect(product)` e não toca em nenhuma venda. `excludeIds`
 *   marca itens já configurados alhures (ex.: já têm multiplicador) em
 *   vez de deixá-los normais.
 *
 * `saleId` só é obrigatório no modo "sale" — nenhum chamador existente
 * muda de comportamento, já que "sale" é o padrão.
 */
export function ProductPicker({
  saleId,
  mode = "sale",
  onSelect,
  excludeIds,
}: {
  saleId?: string;
  mode?: "sale" | "select";
  onSelect?: (product: ProductPick) => void;
  excludeIds?: string[];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductPick[]>([]);
  const [isSearching, startSearch] = useTransition();
  const [isAdding, startAdding] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  // adicionais da empresa: só buscados quando aparece um produto que aceita adicionais
  const [addons, setAddons] = useState<AddonPick[]>([]);
  const addonsLoaded = useRef(false);
  // último termo já respondido: o aviso de "nenhum" só aparece depois da resposta, não enquanto se digita
  const [searched, setSearched] = useState("");

  // os adicionais só são buscados na primeira vez que aparece um produto que aceita adicionais
  useEffect(() => {
    if (mode !== "sale" || addonsLoaded.current || !results.some((pick) => pick.accepts_addons)) return;
    addonsLoaded.current = true;
    void listAddonsAction().then(setAddons);
  }, [mode, results]);

  useEffect(() => {
    if (!query.trim()) {
      // descarta a busca ainda em voo: ela reabria a lista depois do Enter (e dava para adicionar duas vezes)
      requestId.current++;
      setResults([]);
      return;
    }
    const currentRequest = ++requestId.current;
    const timeout = setTimeout(() => {
      startSearch(async () => {
        const picks = await searchProductsAction(query);
        if (requestId.current === currentRequest) {
          setResults(picks);
          setSearched(query);
        }
      });
    }, 300);
    return () => clearTimeout(timeout);
  }, [query]);

  function handleAdd(productId: string, quantity: string, addonIds: string[] = []) {
    if (!saleId) return; // Só chamado no modo "sale" — ver renderização condicional abaixo.
    setError(null);
    startAdding(async () => {
      const formData = new FormData();
      formData.set("itemType", "product");
      formData.set("productId", productId);
      formData.set("quantity", quantity || "1");
      formData.set("discountAmount", "0");
      for (const id of addonIds) formData.append("addonIds", id);
      const result = await addSaleItemAction(saleId, {}, formData);
      if (result?.error) {
        setError(result.error);
      } else {
        setQuery("");
        setResults([]);
      }
    });
  }

  // Enter busca na hora (leitor de código de barras não espera) e, com um só resultado, já usa
  function handleEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    const term = event.currentTarget.value;
    if (event.key !== "Enter" || !term.trim() || isAdding) return;
    event.preventDefault();
    startAdding(async () => {
      const picks = await searchProductsAction(term);
      const [only] = picks;
      // produto que aceita adicionais não entra direto: mostra a linha para escolher os adicionais
      if (!only || picks.length > 1 || (mode === "sale" && only.accepts_addons)) {
        setResults(picks);
        setSearched(term);
        return;
      }
      if (mode === "select") handleSelect(only);
      else handleAdd(only.id, "1");
    });
  }

  function handleSelect(product: ProductPick) {
    onSelect?.(product);
    setQuery("");
    setResults([]);
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        placeholder="Buscar produto por nome, SKU ou código de barras..."
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setError(null);
        }}
        onKeyDown={handleEnter}
      />

      {error && <p className="text-xs text-destructive">{error}</p>}
      {isSearching && <p className="text-xs text-muted-foreground">Buscando...</p>}
      {!isSearching && query.trim() && searched === query && results.length === 0 && (
        <p role="status" className="text-xs text-muted-foreground">Nenhum produto encontrado.</p>
      )}

      {results.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-md border border-border bg-card p-1">
          {results.map((product) =>
            mode === "select" ? (
              <ProductSelectRow
                key={product.id}
                product={product}
                alreadyConfigured={excludeIds?.includes(product.id) ?? false}
                onSelect={() => handleSelect(product)}
              />
            ) : (
              <ProductResultRow
                key={product.id}
                product={product}
                disabled={isAdding}
                addons={product.accepts_addons ? addons : []}
                onAdd={(quantity, addonIds) => handleAdd(product.id, quantity, addonIds)}
              />
            )
          )}
        </ul>
      )}
    </div>
  );
}

function ProductResultRow({
  product,
  disabled,
  addons,
  onAdd,
}: {
  product: ProductPick;
  disabled: boolean;
  addons: AddonPick[];
  onAdd: (quantity: string, addonIds: string[]) => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const [picked, setPicked] = useState<string[]>([]);
  const add = () => onAdd(quantity, picked);
  const outOfStock = product.tracks_stock && product.stock_quantity <= 0;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-secondary">
      <div className="flex flex-col">
        <span className="text-sm text-foreground">{product.name}</span>
        <span className="text-xs text-muted-foreground">
          {product.sku ? `SKU ${product.sku} · ` : ""}
          {formatMoney(product.sale_price)}{product.tracks_stock ? ` · estoque ${formatQuantity(product.stock_quantity)} ${product.unit}` : ""}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          step="0.001"
          min="0.001"
          value={quantity}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setQuantity(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !disabled) add();
          }}
          className="h-8 w-20"
        />
        <button
          type="button"
          disabled={disabled || outOfStock}
          onClick={add}
          className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {outOfStock ? "Sem estoque" : "Adicionar"}
        </button>
      </div>
      {addons.length > 0 && (
        <fieldset className="flex basis-full flex-wrap gap-x-4 gap-y-1">
          <legend className="sr-only">Adicionais de {product.name}</legend>
          {addons.map((addon) => (
            <label key={addon.id} className="flex items-center gap-1.5 text-xs text-foreground">
              <input
                type="checkbox"
                checked={picked.includes(addon.id)}
                onChange={(event) => setPicked((current) => (event.target.checked ? [...current, addon.id] : current.filter((id) => id !== addon.id)))}
                className="h-3.5 w-3.5"
              />
              {addon.name} <span className="text-muted-foreground">+{formatMoney(addon.sale_price)}</span>
            </label>
          ))}
        </fieldset>
      )}
    </li>
  );
}

/** Linha de resultado do modo "select" — sem quantidade/estoque, só escolher o produto. */
function ProductSelectRow({
  product,
  alreadyConfigured,
  onSelect,
}: {
  product: ProductPick;
  alreadyConfigured: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-secondary">
      <div className="flex flex-col">
        <span className="text-sm text-foreground">{product.name}</span>
        <span className="text-xs text-muted-foreground">
          {product.sku ? `SKU ${product.sku} · ` : ""}
          {formatMoney(product.sale_price)}
        </span>
      </div>
      {alreadyConfigured ? (
        <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
          Já configurado
        </span>
      ) : (
        <button
          type="button"
          onClick={onSelect}
          className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary"
        >
          Selecionar
        </button>
      )}
    </li>
  );
}
