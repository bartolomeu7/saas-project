"use client";

import { useRef, useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { saveMessageTemplateAction } from "@/lib/messages/actions";
import { hasStrayBraces, MAX_TEMPLATE_LENGTH, messageKind, PLACEHOLDER_HELP, renderTemplate, STRAY_BRACES_MESSAGE, unknownPlaceholders, type MessageKind } from "@/lib/messages/templates";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { Button } from "@/components/ui/button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Edição de uma mensagem pronta, com os dados que podem ser inseridos e uma amostra de como o cliente vai ler. */
export function MessageTemplateForm({ kind, saved, companyName, exampleService }: { kind: MessageKind; saved: string | null; companyName: string; exampleService?: string }) {
  const info = messageKind(kind)!;
  const [state, formAction] = useFormState(saveMessageTemplateAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [body, setBody] = useState(saved ?? info.defaultBody);
  const field = useRef<HTMLTextAreaElement>(null);
  // Depois de salvar ou restaurar, o servidor devolve o texto vigente: o campo passa a mostrá-lo.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setBody(saved ?? info.defaultBody);
  }

  const unknown = unknownPlaceholders(kind, body);
  const warning = unknown.length ? `Esta mensagem não preenche: ${unknown.map((name) => `{${name}}`).join(", ")}.` : hasStrayBraces(body) ? STRAY_BRACES_MESSAGE : "";

  function insert(name: string) {
    const element = field.current;
    const at = element?.selectionStart ?? body.length;
    const end = element?.selectionEnd ?? at;
    setBody(body.slice(0, at) + `{${name}}` + body.slice(end));
    element?.focus();
  }

  return (
    <section aria-labelledby={`mensagem-${kind}`} className="rounded-xl border border-border bg-card/40 p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id={`mensagem-${kind}`} className="font-semibold">{info.title}</h2>
          <p className="text-sm text-muted-foreground">{info.description}</p>
        </div>
        <span className="text-xs text-muted-foreground">{saved ? "Texto personalizado" : "Texto padrão"}</span>
      </div>
      <form action={formAction} onReset={keepInput} className="grid gap-3">
        <input type="hidden" name="kind" value={kind} />
        <textarea
          ref={field}
          name="body"
          rows={kind === "charge" ? 7 : 4}
          maxLength={MAX_TEMPLATE_LENGTH}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-labelledby={`mensagem-${kind}`}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Inserir:</span>
          {info.placeholders.map((name) => (
            <button key={name} type="button" onClick={() => insert(name)} title={PLACEHOLDER_HELP[name]} className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted/50">
              {`{${name}}`}
              <span className="sr-only"> {PLACEHOLDER_HELP[name]}</span>
            </button>
          ))}
        </div>
        {warning ? <p role="alert" className="text-xs text-amber-700 dark:text-amber-400">⚠ {warning}</p> : null}
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
          <p className="mb-1 text-xs text-muted-foreground">Como o cliente vai ler (exemplo)</p>
          <p className="whitespace-pre-wrap break-words text-sm">{renderTemplate(body, { ...info.sample, ...(exampleService ? { servico: exampleService, itens: info.sample.itens?.replace("Lavagem simples", exampleService) } : {}), empresa: companyName })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton state={state} pendingLabel="Salvando..." className="w-fit">Salvar</SubmitButton>
          {saved ? (
            <Button type="submit" name="restore" value="1" variant="outline">Voltar ao padrão</Button>
          ) : null}
        </div>
        {state.error === warning ? null : <FormMessage state={state} />}
      </form>
    </section>
  );
}
