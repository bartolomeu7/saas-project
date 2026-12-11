"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** O endereço do link de agendamento, para copiar ou mandar por WhatsApp. */
export function BookingLinkBox({ url, enabled, label = "Endereço do link de agendamento", shareText = "Agende o seu horário" }: { url: string; enabled: boolean; label?: string; shareText?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // sem permissão da área de transferência: a pessoa seleciona o texto do campo
    }
  }

  return (
    <div className="grid max-w-xl gap-2 rounded-lg border bg-card/40 p-4">
      <p className="text-sm font-medium">Seu link {enabled ? "" : "(desligado)"}</p>
      <input readOnly value={url} aria-label={label} onFocus={(event) => event.currentTarget.select()} className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}>{copied ? "Copiado!" : "Copiar link"}</Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${shareText}: ${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-muted/40"
        >
          Enviar por WhatsApp
        </a>
      </div>
      <p className="text-xs text-muted-foreground">O link não aparece em buscadores: quem divulga é você.</p>
    </div>
  );
}
