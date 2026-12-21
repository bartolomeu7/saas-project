"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { ActionResult } from "@/lib/auth/actions";
import { updateModulesSettingsAction } from "@/lib/companies/niche-actions";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { ModulePicker } from "@/components/shared/module-picker";
import { Button } from "@/components/ui/button";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";

const initialState: ActionResult = {};

/** Módulos ligados. `suggested` é o padrão do ramo salvo, para quem já usava o sistema. */
export function CompanyModulesForm({ essential, enabled, suggested, niche }: { essential: string[]; enabled: string[]; suggested: string[]; niche?: string | null }) {
  const [state, formAction] = useFormState(updateModulesSettingsAction, initialState);
  const keepInput = useKeepInputOnError(state);
  // Trocar a chave redesenha as caixas com a sugestão; nada é gravado até salvar.
  const [picked, setPicked] = useState({ key: 0, enabled });

  return (
    <form action={formAction} onReset={keepInput} className="grid gap-4">
      <ModulePicker key={picked.key} essential={essential} enabled={picked.enabled} niche={niche} />
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton state={state} pendingLabel="Salvando..." className="w-auto">
          Salvar módulos
        </SubmitButton>
        <Button type="button" variant="outline" onClick={() => setPicked({ key: picked.key + 1, enabled: suggested })}>
          Marcar o sugerido para o meu ramo
        </Button>
      </div>
    </form>
  );
}
