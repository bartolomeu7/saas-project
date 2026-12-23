"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useSearchBox } from "@/components/app/use-search-box";

/**
 * Busca por nome, SKU ou código de barras. Mesmo padrão de
 * CustomerSearch: debounce, atualiza a URL (?q=...), reseta página,
 * sempre filtra no servidor.
 */
export function ProductSearch({ singular = "produto", plural = "produtos" }: { singular?: string; plural?: string }) {
  const { value, setValue, isPending } = useSearchBox();

  return (
    <div className="flex items-center gap-2 sm:min-w-[320px]">
      <div className="relative w-full max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label={`Buscar ${plural} por nome, SKU ou código de barras`}
          placeholder={`Buscar ${singular}...`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="pl-9"
        />
      </div>
      {isPending && (
        <span className="text-xs text-muted-foreground">Buscando...</span>
      )}
    </div>
  );
}
