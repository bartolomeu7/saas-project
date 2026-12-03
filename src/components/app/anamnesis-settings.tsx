"use client";

import { useState, useTransition } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { saveAnamnesisTemplateAction, setAnamnesisAccessAction } from "@/lib/anamnesis/actions";
import { MAX_QUESTIONS, QUESTION_TYPE_LABELS, type Question } from "@/lib/anamnesis/model";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm text-foreground";

/** Configurações → Anamnese: as perguntas da ficha. */
export function AnamnesisTemplateEditor({ questions }: { questions: Question[] }) {
  const [rows, setRows] = useState(() => questions.map((q, id) => ({ id, label: q.label, type: q.type as string, options: (q.options ?? []).join(", ") })));
  const [state, setState] = useState<ActionResult>({});
  const [pending, start] = useTransition();
  const change = (id: number, patch: Partial<(typeof rows)[number]>) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-3">
      {rows.map((row, i) => (
        <fieldset key={row.id} className="grid gap-2 rounded-lg border p-3">
          <legend className="px-1 text-xs text-muted-foreground">Pergunta {i + 1}</legend>
          <input aria-label={`Texto da pergunta ${i + 1}`} value={row.label} maxLength={200} onChange={(e) => change(row.id, { label: e.target.value })} className={field} />
          <div className="flex flex-wrap gap-2">
            <select aria-label={`Tipo da pergunta ${i + 1}`} value={row.type} onChange={(e) => change(row.id, { type: e.target.value })} className={`${field} sm:w-56`}>
              {Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRows((list) => list.filter((r) => r.id !== row.id))}>Remover</Button>
          </div>
          {row.type === "choice" ? (
            <input aria-label={`Opções da pergunta ${i + 1}`} value={row.options} placeholder="Opções separadas por vírgula" onChange={(e) => change(row.id, { options: e.target.value })} className={field} />
          ) : null}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={rows.length >= MAX_QUESTIONS} onClick={() => setRows((list) => [...list, { id: Math.max(-1, ...list.map((r) => r.id)) + 1, label: "", type: "yes_no", options: "" }])}>
          + Pergunta
        </Button>
        <Button type="button" disabled={pending} onClick={() => start(async () => setState(await saveAnamnesisTemplateAction(rows)))}>
          {pending ? "Salvando…" : "Salvar perguntas"}
        </Button>
      </div>
      {state.error || state.success ? <FormMessage state={state} /> : null}
      <p className="text-xs text-muted-foreground">Mudar as perguntas não altera as fichas já preenchidas.</p>
    </div>
  );
}

/** Equipe → profissional: libera ou retira o acesso às respostas das fichas. */
export function AnamnesisAccessForm({ professionalId, allowed }: { professionalId: string; allowed: boolean }) {
  const [state, formAction] = useFormState(setAnamnesisAccessAction.bind(null, professionalId), {} as ActionResult);
  const keepInput = useKeepInputOnError(state);
  return (
    <form action={formAction} onReset={keepInput} className="grid gap-3">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="allowed" defaultChecked={allowed} key={String(allowed)} className="mt-1" />
        <span>Pode ver e preencher fichas de anamnese (dados de saúde dos clientes)</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton state={state} pendingLabel="Salvando..." className="w-full sm:w-fit">Salvar acesso</SubmitButton>
    </form>
  );
}
