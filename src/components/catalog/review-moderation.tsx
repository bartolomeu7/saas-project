"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { moderateReviewAction } from "@/lib/catalog/staff-actions";
import { REVIEW_REPLY_MAX, type ReviewStatus } from "@/lib/catalog/reviews";

/** Aprovar, ocultar e responder. Só dono e administrador veem (o banco confere o papel de novo). */
export function ReviewModeration({ id, status, reply }: { id: string; status: ReviewStatus; reply: string | null }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState(reply ?? "");

  const run = (next: "approved" | "hidden" | null, nextReply: string | null, done: string) =>
    start(async () => {
      const result = await moderateReviewAction(id, next, nextReply);
      if (result.error) toast.error(result.error);
      else toast.success(done);
    });

  const typed = text.trim();
  return (
    <div className="grid gap-3 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        {status !== "approved" ? (
          <Button type="button" size="sm" disabled={pending} onClick={() => run("approved", null, "Avaliação aprovada.")}>
            {status === "hidden" ? "Aprovar de novo" : "Aprovar"}
          </Button>
        ) : null}
        {status !== "hidden" ? (
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run("hidden", null, "Avaliação oculta.")}>
            Ocultar
          </Button>
        ) : null}
      </div>
      <label className="grid gap-1 text-sm">
        <span className="font-medium">Resposta da loja</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={REVIEW_REPLY_MAX}
          rows={2}
          className="w-full min-w-0 rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
        />
        <span className="text-xs text-muted-foreground">Aparece na loja junto com a avaliação, quando ela estiver aprovada. {text.length}/{REVIEW_REPLY_MAX}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={pending || !typed || typed === (reply ?? "")} onClick={() => run(null, typed, "Resposta salva.")}>
          {reply ? "Atualizar resposta" : "Responder"}
        </Button>
        {reply ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setText("");
              run(null, "", "Resposta removida.");
            }}
          >
            Remover resposta
          </Button>
        ) : null}
      </div>
    </div>
  );
}
