"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copia o texto de um modelo de mensagem. */
export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          // sem permissão da área de transferência: a pessoa ainda pode selecionar o texto
        }
      }}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {done ? "Copiado" : "Copiar"}
    </button>
  );
}
