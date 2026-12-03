"use client";

import { useState, useTransition } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { createAnamnesisAction, deleteAnamnesisAction, openAnamnesisAction, type OpenedAnamnesis } from "@/lib/anamnesis/actions";
import type { AnamnesisSummary } from "@/lib/anamnesis/queries";
import type { AnamnesisAccess, Question } from "@/lib/anamnesis/model";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import { toastOnSuccess } from "@/lib/toast-on-success";

const field = "w-full min-w-0 rounded-md border bg-background px-3 py-2 text-sm text-foreground";
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function Record({ record }: { record: AnamnesisSummary }) {
  const [opened, setOpened] = useState<OpenedAnamnesis | null>(null);
  const [pending, start] = useTransition();

  return (
    <li className="rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {when.format(new Date(record.created_at))} · preenchida por {record.filled_by_name ?? "usuário removido"}
        </span>
        {record.can_open ? (
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => (opened ? setOpened(null) : start(async () => setOpened(await openAnamnesisAction(record.id))))}>
            {opened ? "Fechar" : pending ? "Abrindo…" : "Ver respostas"}
          </Button>
        ) : null}
      </div>
      {opened && "error" in opened ? <p role="alert" className="mt-2 text-destructive">{opened.error}</p> : null}
      {opened && !("error" in opened) ? (
        <dl className="mt-3 grid gap-2 border-t pt-3">
          {opened.answers.map((answer, i) => (
            <div key={i}>
              <dt className="text-xs text-muted-foreground">{answer.label}</dt>
              <dd className="whitespace-pre-wrap">{answer.value || "—"}</dd>
            </div>
          ))}
          {opened.guardian_name ? (
            <div>
              <dt className="text-xs text-muted-foreground">Responsável que autorizou</dt>
              <dd>{opened.guardian_name}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}

function NewRecordForm({ customerId, questions, stamp, minorByBirth }: { customerId: string; questions: Question[]; stamp: string; minorByBirth: boolean }) {
  const [state, formAction] = useFormState(toastOnSuccess(createAnamnesisAction.bind(null, customerId)), {} as ActionResult);
  const keepInput = useKeepInputOnError(state);
  const [minor, setMinor] = useState(false);
  const needsGuardian = minorByBirth || minor;

  return (
    <details className="rounded-lg border p-4 text-sm">
      <summary className="cursor-pointer font-medium">Nova ficha</summary>
      <form action={formAction} onReset={keepInput} className="mt-4 grid gap-4">
        <input type="hidden" name="stamp" value={stamp} />
        {questions.map((question, i) => (
          <label key={`${stamp}-${i}`} className="grid gap-1">
            <span>{question.label}</span>
            {question.type === "text" ? (
              <textarea name={`q${i}`} rows={2} maxLength={1000} className={field} />
            ) : (
              <select name={`q${i}`} defaultValue="" className={field}>
                <option value="">Não respondido</option>
                {(question.type === "yes_no" ? ["Sim", "Não"] : (question.options ?? [])).map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            )}
          </label>
        ))}
        {minorByBirth ? (
          <p className="text-xs text-muted-foreground">Pela data de nascimento, este cliente é menor de 18 anos.</p>
        ) : (
          <label className="flex items-start gap-2">
            <input type="checkbox" name="minor" checked={minor} onChange={(e) => setMinor(e.target.checked)} className="mt-1" />
            <span>É menor de 18 anos</span>
          </label>
        )}
        {needsGuardian ? (
          <label className="grid gap-1">
            <span>Nome do pai, mãe ou responsável que autorizou</span>
            <input name="guardianName" required minLength={3} maxLength={160} className={field} />
          </label>
        ) : null}
        <label className="flex items-start gap-2">
          <input type="checkbox" name="authorized" required className="mt-1" />
          <span>{needsGuardian ? "O responsável" : "O cliente"} foi informado e autorizou o registro destas informações de saúde.</span>
        </label>
        <FormMessage state={state} />
        <SubmitButton state={state} pendingLabel="Salvando..." className="w-full sm:w-fit">Salvar ficha</SubmitButton>
      </form>
    </details>
  );
}

/** Aba Anamnese do cliente. Fora da impressão: são dados de saúde. */
export function CustomerAnamnesisTab({
  customerId,
  access,
  records,
  questions,
  stamp,
  minorByBirth,
}: {
  customerId: string;
  access: AnamnesisAccess;
  records: AnamnesisSummary[];
  questions: Question[];
  stamp: string;
  minorByBirth: boolean;
}) {
  const [deleteState, setDeleteState] = useState<ActionResult>({});
  const [deleting, startDelete] = useTransition();
  const canFill = access === "manager" || access === "allowed";

  return (
    <div className="grid gap-4 print:hidden">
      <p className="text-sm text-muted-foreground">
        {canFill
          ? "Informações de saúde do cliente. Registre só o necessário para o atendimento. Cada abertura fica registrada."
          : "Só o dono, o gerente e quem eles autorizarem veem as respostas."}
      </p>
      {records.length ? (
        <ul className="grid gap-2">
          {records.map((record) => <Record key={record.id} record={record} />)}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhuma ficha preenchida.</p>
      )}
      {canFill ? <NewRecordForm key={records.length} customerId={customerId} questions={questions} stamp={stamp} minorByBirth={minorByBirth} /> : null}
      {access === "manager" && records.length ? (
        <div className="grid gap-2">
          <ConfirmDialog
            trigger={<Button type="button" variant="outline" size="sm" className="w-fit text-destructive" disabled={deleting}>Apagar fichas deste cliente</Button>}
            title="Apagar todas as fichas deste cliente?"
            description="As respostas são apagadas e não dá para recuperar pela tela."
            confirmLabel="Apagar fichas"
            destructive
            onConfirm={() => startDelete(async () => setDeleteState(await deleteAnamnesisAction(customerId)))}
          />
        </div>
      ) : null}
      {deleteState.error || deleteState.success ? <FormMessage state={deleteState} /> : null}
    </div>
  );
}
