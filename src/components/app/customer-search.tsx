"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useSearchBox } from "@/components/app/use-search-box";

/**
 * Busca por nome, telefone, e-mail, documento ou placa. Atualiza a URL (?q=...)
 * com debounce, sempre resetando a página para 1 — a listagem em si é
 * feita no servidor a partir do searchParam, nunca carregando todos os
 * clientes no client para filtrar localmente.
 */
export function CustomerSearch({ byPlate = false }: { byPlate?: boolean }) {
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
          aria-label="Buscar clientes por nome, telefone, e-mail ou documento"
          placeholder={byPlate ? "Nome, telefone ou placa..." : "Buscar cliente..."}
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
