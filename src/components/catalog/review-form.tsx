"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { Star } from "lucide-react";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { submitReviewAction, type ReviewState } from "@/lib/catalog/review-actions";
import { REVIEW_COMMENT_MAX, starsText } from "@/lib/catalog/reviews";

const initialState: ReviewState = {};

export function ReviewForm({ slug, token, company, openedAt }: { slug: string; token: string; company: string; openedAt: number }) {
  const [state, formAction] = useFormState(submitReviewAction, initialState);
  const keepInput = useKeepInputOnError(state);
  // a nota e o comentário são controlados: as estrelas pintadas e o contador dependem deles
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");

  if (state.done) {
    return (
      <p role="status" className="grid gap-1 rounded-lg border border-green-600/40 bg-green-500/10 p-4 text-center">
        <span className="text-lg font-semibold">Obrigado pela avaliação!</span>
        <span className="text-sm text-muted-foreground">{company} vai ler. Ela aparece na loja depois que a loja aprovar.</span>
      </p>
    );
  }

  const shown = hover || stars;
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="openedAt" value={openedAt} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" />

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Qual nota você dá para o pedido?</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} onMouseEnter={() => setHover(n)} className="cursor-pointer rounded-md p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
              <input type="radio" name="stars" value={n} required checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              <span className="sr-only">{starsText(n)}</span>
              <Star aria-hidden="true" className={`h-9 w-9 ${n <= shown ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`} />
            </label>
          ))}
        </div>
        <p className="min-h-5 text-sm text-muted-foreground" aria-live="polite">{stars ? starsText(stars) : "Toque em uma estrela"}</p>
      </fieldset>

      <label className="grid gap-1 text-sm">
        <span className="font-medium">Quer contar como foi? (opcional)</span>
        <textarea
          name="comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={REVIEW_COMMENT_MAX}
          rows={4}
          className="w-full min-w-0 rounded-md border bg-background px-3 py-2 text-base sm:text-sm"
        />
        <span className="flex justify-between gap-3 text-xs text-muted-foreground">
          <span>Não escreva telefone, endereço nem outros dados pessoais.</span>
          <span aria-hidden="true">{comment.length}/{REVIEW_COMMENT_MAX}</span>
        </span>
      </label>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4" />
        <span>
          Autorizo {company} a mostrar esta avaliação na loja com o meu primeiro nome e a inicial do sobrenome (ex.: Maria S.), conforme a{" "}
          <a href="/politica-de-privacidade" target="_blank" rel="noopener noreferrer" className="underline">Política de Privacidade</a>.
        </span>
      </label>

      <FormMessage state={{ error: state.error }} />
      <SubmitButton state={state} pendingLabel="Enviando..." disabled={stars === 0} className="h-12 w-full">
        {stars === 0 ? "Escolha uma nota" : "Enviar avaliação"}
      </SubmitButton>
      <p className="text-center text-xs text-muted-foreground">A loja lê antes de mostrar e pode responder. Você só avalia uma vez, e depois não dá para editar.</p>
    </form>
  );
}
