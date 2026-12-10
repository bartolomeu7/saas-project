"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Caixa de busca das listas: grava ?q= na URL com debounce (voltando à página 1) e acompanha a URL quando
 * ela muda por fora (clique no menu, voltar do navegador) — antes o texto antigo ficava na caixa.
 */
export function useSearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlValue = searchParams.get("q") ?? "";
  const [value, setValue] = useState(urlValue);
  const [sent, setSent] = useState(urlValue);
  const [seen, setSeen] = useState(urlValue);
  const [isPending, startTransition] = useTransition();

  // enquanto a nossa própria navegação não terminou, a URL ainda pode estar atrasada em relação ao digitado
  if (!isPending && urlValue !== seen) {
    setSeen(urlValue);
    if (urlValue !== sent) {
      setSent(urlValue);
      setValue(urlValue);
    }
  }

  useEffect(() => {
    // nada digitado de novo: não recarrega a lista ao abrir a página (e não perde a página atual)
    if (value === sent) return;
    const timeout = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set("q", value);
      else params.delete("q");
      params.delete("page");

      setSent(value);
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`);
      });
    }, 250);

    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return { value, setValue, isPending };
}
