"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormState } from "react-dom";
import { BUSINESS_REGIMES, GENERIC_NICHE, NICHES } from "@/config/niches";
import type { ActionResult } from "@/lib/auth/actions";
import { finishOnboardingAction, saveBusinessRegimeAction, saveNicheAction } from "@/lib/companies/niche-actions";
import { ModulePicker } from "@/components/shared/module-picker";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { Input } from "@/components/ui/input";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function OptionCard({ name, value, label, description, defaultChecked, hidden, onSelect }: {
  name: string;
  value: string;
  label: string;
  description: string;
  defaultChecked: boolean;
  hidden?: boolean;
  onSelect?: () => void;
}) {
  return (
    <label className={`${hidden ? "hidden" : "flex"} cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/10`}>
      <input type="radio" name={name} value={value} defaultChecked={defaultChecked} onChange={onSelect} required className="mt-1 h-4 w-4" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}

export function BusinessRegimeForm({ current }: { current: string }) {
  const [state, formAction] = useFormState(saveBusinessRegimeAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="sr-only">Tipo de empresa</legend>
        {BUSINESS_REGIMES.map((regime) => (
          <OptionCard key={regime.value} name="businessRegime" value={regime.value} label={regime.label} description={regime.description} defaultChecked={current === regime.value} />
        ))}
      </fieldset>
      <FormMessage state={state} />
      <SubmitButton state={state} pendingLabel="Salvando...">Continuar</SubmitButton>
    </form>
  );
}

export function NicheForm({ current }: { current: string | null }) {
  const [state, formAction] = useFormState(saveNicheAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [selected, setSelected] = useState(current);
  const [search, setSearch] = useState("");
  const term = plain(search.trim());

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4">
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        // Enter na busca não pode finalizar o cadastro.
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
        placeholder="Buscar ramo..."
        aria-label="Buscar ramo de atividade"
      />
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Ramo de atividade</legend>
        {NICHES.map((niche) => {
          const other = niche.slug === GENERIC_NICHE.slug;
          return (
            <OptionCard
              key={niche.slug}
              name="niche"
              value={niche.slug}
              label={other ? "Outro" : niche.name}
              description={niche.description}
              defaultChecked={current === niche.slug}
              // "Outro" é fixo; escondido pela busca, o escolhido continua no formulário.
              hidden={!other && !plain(`${niche.name} ${niche.description}`).includes(term)}
              onSelect={() => setSelected(niche.slug)}
            />
          );
        })}
      </fieldset>
      {selected === GENERIC_NICHE.slug ? (
        <label className="grid gap-1.5 text-sm font-medium">
          Qual é o seu ramo? (opcional)
          <Input name="nicheCustom" maxLength={80} placeholder="Ex.: pet shop, papelaria" />
        </label>
      ) : null}
      <FormMessage state={state} />
      <SubmitButton state={state} pendingLabel="Salvando...">Continuar</SubmitButton>
      <Link href="/onboarding/tipo-empresa" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
        Voltar
      </Link>
    </form>
  );
}

export function ModulesForm({ essential, enabled, niche }: { essential: string[]; enabled: string[]; niche?: string }) {
  const [state, formAction] = useFormState(finishOnboardingAction, initialState);
  const keepInput = useKeepInputOnError(state);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4">
      <ModulePicker essential={essential} enabled={enabled} niche={niche} />
      <FormMessage state={state} />
      <SubmitButton state={state} pendingLabel="Salvando...">Finalizar e entrar</SubmitButton>
      <Link href="/onboarding/ramo" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
        Voltar
      </Link>
    </form>
  );
}
