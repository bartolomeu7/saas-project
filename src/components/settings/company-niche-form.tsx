"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { BUSINESS_REGIMES, GENERIC_NICHE, NICHES } from "@/config/niches";
import type { ActionResult } from "@/lib/auth/actions";
import { updateNicheSettingsAction } from "@/lib/companies/niche-actions";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { FormField } from "@/components/shared/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Tipo de empresa e ramo (as respostas do onboarding). Só proprietário e administradores; o banco confere. */
export function CompanyNicheForm({ regime, niche, nicheCustom }: { regime: string; niche: string; nicheCustom: string }) {
  const [state, formAction] = useFormState(updateNicheSettingsAction, initialState);
  const keepInput = useKeepInputOnError(state);
  const [selected, setSelected] = useState(niche);

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4 sm:grid-cols-2">
      <FormField label="Tipo de empresa">
        <NativeSelect name="businessRegime" defaultValue={regime}>
          {regime === "nao_informado" ? <option value="nao_informado">Não informado</option> : null}
          {BUSINESS_REGIMES.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label="Ramo de atividade">
        <NativeSelect name="niche" defaultValue={niche} onChange={(event) => setSelected(event.target.value)}>
          {NICHES.map((option) => (
            <option key={option.slug} value={option.slug}>{option.name}</option>
          ))}
        </NativeSelect>
      </FormField>
      {selected === GENERIC_NICHE.slug ? (
        <FormField label="Qual é o seu ramo? (opcional)" className="sm:col-span-2">
          <Input name="nicheCustom" defaultValue={nicheCustom} maxLength={80} placeholder="Ex.: pet shop, papelaria" />
        </FormField>
      ) : null}
      <div className="sm:col-span-2">
        <FormMessage state={state} />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton state={state} pendingLabel="Salvando..." className="w-auto">
          Salvar tipo e ramo
        </SubmitButton>
      </div>
    </form>
  );
}
