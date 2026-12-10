"use client";

import { useCallback, type FormEvent } from "react";

/**
 * Mantém o que a pessoa digitou quando o servidor responde com erro.
 *
 * Por padrão o React limpa os campos de um `<form action={...}>` assim que a ação termina, mesmo
 * quando deu erro (SKU repetido, conflito de horário…) — e a pessoa perdia tudo e tinha de digitar
 * de novo. Esse "limpar" é o evento `reset` do formulário, que pode ser cancelado.
 *
 * Uso: `const keepInput = useKeepInputOnError(state);` e `<form action={formAction} onReset={keepInput}>`.
 * Com erro, os campos ficam como estavam; com sucesso, os campos de texto são limpos, mas caixas,
 * opções e listas continuam como a pessoa deixou (ver abaixo).
 *
 * O React limpa o formulário só depois de renderizar com o resultado da ação, então o `state` que
 * este handler enxerga já é o do envio que acabou de terminar.
 */
export function useKeepInputOnError(state: { error?: string | undefined } | undefined) {
  const hasError = Boolean(state?.error);
  return useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      if (hasError) return event.preventDefault();
      // No sucesso o reset voltava caixas e listas ao valor da abertura da tela, enquanto o estado e o
      // banco ficavam com o novo: salvar de novo desfazia a mudança. Guarda a escolha e devolve depois.
      const form = event.currentTarget;
      const checks = Array.from(form.querySelectorAll<HTMLInputElement>("input[type=checkbox], input[type=radio]"), (el) => [el, el.checked] as const);
      const selects = Array.from(form.querySelectorAll("select"), (el) => [el, el.value] as const);
      queueMicrotask(() => {
        for (const [el, checked] of checks) el.checked = checked;
        for (const [el, value] of selects) el.value = value;
      });
    },
    [hasError]
  );
}
