"use client";

import { useEffect, useId, useState, useTransition, type KeyboardEvent } from "react";
import { searchAgendaCustomersAction } from "@/lib/agenda/actions";
import { quickCreateCustomerAction } from "@/lib/customers/actions";
import { Button } from "@/components/ui/button";

export interface PickedCustomer {
  id: string;
  name: string;
  phone: string | null;
}

const field = "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";

/** Enter dentro da busca ou do cadastro rápido não pode enviar o agendamento inteiro. */
const onEnter = (run?: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  run?.();
};

/** Cliente do agendamento: busca por nome ou telefone e, se não existir, cadastro sem sair da tela. */
export function CustomerPicker({ value, onChange }: { value: PickedCustomer | null; onChange: (customer: PickedCustomer | null) => void }) {
  // O formulário pode estar na página e na janela ao mesmo tempo: o rótulo precisa de um id por instância.
  const labelId = useId();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<PickedCustomer[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    const query = term.trim();
    if (query.length < 2) {
      setResults(null);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      searchAgendaCustomersAction(query).then(
        (found) => current && setResults(found),
        () => current && setResults([])
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term]);

  function pick(customer: PickedCustomer) {
    onChange(customer);
    setTerm("");
    setResults(null);
    setCreating(false);
  }

  function openCreate() {
    const typed = term.trim();
    const isPhone = /^[\d\s()+.-]+$/.test(typed);
    setName(isPhone ? "" : typed);
    setPhone(isPhone ? typed : "");
    setError("");
    setCreating(true);
  }

  function save() {
    if (saving) return;
    startSaving(async () => {
      // Sem o catch, uma queda de conexão trocaria a Agenda inteira pela tela de erro e apagaria o que foi digitado.
      try {
        const result = await quickCreateCustomerAction(name, phone);
        if ("error" in result) setError(result.error);
        else pick(result);
      } catch {
        setError("Não foi possível salvar o cliente. Confira a conexão e tente de novo.");
      }
    });
  }

  return (
    <div className="grid grid-cols-1 gap-2 text-sm">
      <span id={labelId}>Cliente</span>
      <input type="hidden" name="customerId" value={value?.id ?? ""} />
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
          <span className="min-w-0 truncate">
            {value.name}
            {value.phone ? <span className="text-muted-foreground"> · {value.phone}</span> : null}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>Trocar</Button>
        </div>
      ) : creating ? (
        <fieldset className="grid gap-2 rounded-md border p-3">
          <legend className="px-1 text-xs text-muted-foreground">Novo cliente</legend>
          <input aria-label="Nome do novo cliente" placeholder="Nome" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={onEnter(save)} className={field} autoFocus />
          <input aria-label="Telefone ou WhatsApp do novo cliente" placeholder="Telefone / WhatsApp (opcional)" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} onKeyDown={onEnter(save)} className={field} />
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={save} disabled={saving}>{saving ? "Salvando..." : "Salvar e usar"}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setCreating(false)}>Voltar</Button>
          </div>
        </fieldset>
      ) : (
        <>
          <input
            type="search"
            aria-labelledby={labelId}
            placeholder="Nome ou telefone (opcional)"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={onEnter()}
            className={field}
            autoComplete="off"
          />
          <p role="status" className="sr-only">{results ? `${results.length} cliente(s) encontrado(s)` : ""}</p>
          {results ? (
            <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
              {results.map((customer) => (
                <li key={customer.id}>
                  <button type="button" onClick={() => pick(customer)} className="flex w-full justify-between gap-2 px-3 py-2 text-left hover:bg-muted/50 focus:bg-muted/50 focus:outline-none">
                    <span className="min-w-0 truncate">{customer.name}</span>
                    <span className="shrink-0 text-muted-foreground">{customer.phone}</span>
                  </button>
                </li>
              ))}
              {results.length === 0 ? <li className="px-3 py-2 text-muted-foreground">Nenhum cliente encontrado.</li> : null}
            </ul>
          ) : null}
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={openCreate}>+ Cadastrar novo cliente</Button>
        </>
      )}
    </div>
  );
}
