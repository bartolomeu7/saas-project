import type { FormEvent } from "react";
import { OPTIONAL_MODULES, toggleModule } from "@/config/niches";
import { Badge } from "@/components/ui/badge";
import { moduleName } from "@/config/niche-labels";

/** Sem isso o servidor religa em silêncio o módulo desmarcado de que outro marcado depende. */
function syncBoxes(event: FormEvent<HTMLFieldSetElement>) {
  const clicked = event.target as HTMLInputElement;
  const boxes = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>('input[name="module"]'));
  const on = toggleModule(boxes.filter((box) => box.checked).map((box) => box.value), clicked.value, clicked.checked);
  for (const box of boxes) box.checked = on.includes(box.value);
}

/** Caixas de marcar dos módulos (campo "module"). `essential` ganha o selo. */
export function ModulePicker({ essential, enabled, niche }: { essential: string[]; enabled: string[]; niche?: string | null }) {
  const nameOf = (id: string) => {
    const found = OPTIONAL_MODULES.find((other) => other.id === id);
    return moduleName(niche, `/app/${id}`, found?.label ?? id).label;
  };
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2" onChange={syncBoxes}>
      <legend className="mb-2 text-sm text-muted-foreground">
        Dashboard, Clientes, Vendas, Financeiro, Relatórios, Equipe, Assinatura e Configurações ficam sempre ligados.
      </legend>
      {OPTIONAL_MODULES.map((module) => (
        <label key={module.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/10">
          <input type="checkbox" name="module" value={module.id} defaultChecked={enabled.includes(module.id)} className="mt-1 h-4 w-4" />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {nameOf(module.id)}
              {essential.includes(module.id) ? <Badge>Essencial</Badge> : null}
            </span>
            <span className="block text-xs text-muted-foreground">
              {module.description}
              {module.requires.length
                ? `. Liga também ${module.requires.map(nameOf).join(" e ")}.`
                : ""}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
