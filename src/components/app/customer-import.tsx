"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { importCustomersAction, type ImportResult } from "@/lib/customers/actions";
import { decodeCsv, MAX_IMPORT, rowsFromCsv, type ImportRow } from "@/lib/customers/import";
import { Button } from "@/components/ui/button";

interface PickedContact {
  name?: string[];
  tel?: string[];
  email?: string[];
}
interface ContactsApi {
  select(props: string[], options?: { multiple?: boolean }): Promise<PickedContact[]>;
}

/** Importar clientes: contatos do celular (Chrome no Android) ou planilha CSV. Sempre mostra a prévia antes de salvar. */
export function CustomerImport() {
  // No servidor (e na primeira pintura) não há API de contatos: falso até o navegador responder.
  const canPickContacts = useSyncExternalStore(
    () => () => {},
    () => "contacts" in navigator && "ContactsManager" in window,
    () => false,
  );
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  function load(list: ImportRow[]) {
    setMessage("");
    setResult(null);
    if (list.length === 0) {
      setRows(null);
      setMessage("Nenhum contato encontrado.");
      return;
    }
    setRows(list);
    start(async () => setResult(await importCustomersAction(list, false)));
  }

  async function pickContacts() {
    try {
      const picked = await (navigator as unknown as { contacts: ContactsApi }).contacts.select(["name", "tel", "email"], { multiple: true });
      load(picked.map((c) => ({ name: c.name?.[0] ?? "", phone: c.tel?.[0] ?? "", email: c.email?.[0] ?? "" })));
    } catch {
      setMessage("Não foi possível abrir os contatos. Use a planilha.");
    }
  }

  async function pickFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 1_000_000) return setMessage("Arquivo grande demais (máximo 1 MB).");
    load(rowsFromCsv(decodeCsv(await file.arrayBuffer())));
  }

  function save() {
    if (!rows) return;
    start(async () => {
      const done = await importCustomersAction(rows, true);
      setResult(done);
      if (!("error" in done) && done.saved) setRows(null);
    });
  }

  const ok = result && !("error" in result) ? result : null;
  const done = ok?.saved === true;

  return (
    <div className="grid gap-5">
      <div className="grid gap-3 rounded-lg border p-4 text-sm">
        <p>
          Só o <strong>nome</strong> e o <strong>telefone</strong> são lidos (e e-mail e nascimento, se vierem na planilha). Quem já está cadastrado com o mesmo telefone não é repetido.
          Nada é enviado aos clientes e nenhum ponto é dado.
        </p>
        <div className="flex flex-wrap gap-2">
          {canPickContacts ? (
            <Button type="button" onClick={pickContacts} disabled={pending}>
              Escolher nos contatos do celular
            </Button>
          ) : null}
          <label className="inline-flex h-10 cursor-pointer items-center rounded-md border px-4 text-sm font-medium hover:bg-muted">
            Enviar planilha (CSV)
            <input type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
        {!canPickContacts ? (
          <p className="text-xs text-muted-foreground">
            Escolher nos contatos só funciona no Chrome do Android. No computador, use a planilha: primeira linha &quot;nome;telefone&quot; (e, se quiser, &quot;nascimento;email&quot;), até {MAX_IMPORT} por vez.
          </p>
        ) : null}
        {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
      </div>

      {pending && !result ? <p className="text-sm text-muted-foreground">Conferindo…</p> : null}
      {result && "error" in result ? <p role="alert" className="text-sm text-destructive">{result.error}</p> : null}

      {ok ? (
        <div className="grid gap-3 rounded-lg border p-4 text-sm" aria-live="polite">
          <p className="font-medium">
            {done ? `${ok.created} cliente(s) importado(s).` : `${ok.ready.length} para importar`}
            {ok.duplicates ? ` · ${ok.duplicates} já cadastrado(s) ou repetido(s)` : ""}
            {ok.invalid.length ? ` · ${ok.invalid.length} com problema` : ""}
            {ok.overLimit ? ` · ${ok.overLimit} além do limite de ${MAX_IMPORT} (ignorados)` : ""}
          </p>
          {!done && ok.ready.length ? (
            <ul className="max-h-60 divide-y overflow-auto rounded-md border">
              {ok.ready.map((r, i) => (
                <li key={i} className="flex justify-between gap-3 px-3 py-1.5">
                  <span className="truncate">{r.name}</span>
                  <span className="shrink-0 text-muted-foreground">{r.phone}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {ok.invalid.length ? (
            <ul className="list-disc pl-5 text-xs text-muted-foreground">
              {ok.invalid.map((i, n) => (
                <li key={n}>{i.name || "(sem nome)"}: {i.reason}</li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {!done && ok.ready.length ? (
              <Button type="button" onClick={save} disabled={pending}>
                {pending ? "Importando…" : `Importar ${ok.ready.length} cliente(s)`}
              </Button>
            ) : null}
            {done ? (
              <Link href="/app/clientes" className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
                Ver clientes
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
