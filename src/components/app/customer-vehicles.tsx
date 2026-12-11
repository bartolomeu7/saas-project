"use client";

import { useTransition } from "react";
import { useFormState } from "react-dom";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { FormMessage } from "@/components/shared/auth/form-message";
import { SubmitButton } from "@/components/shared/auth/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKeepInputOnError } from "@/hooks/use-keep-input-on-error";
import type { ActionResult } from "@/lib/auth/actions";
import { addCustomerVehicleAction, removeCustomerVehicleAction } from "@/lib/customers/vehicle-actions";
import type { CustomerVehicle } from "@/types/customer";

const initialState: ActionResult = {};

export function CustomerVehicles({ customerId, vehicles }: { customerId: string; vehicles: CustomerVehicle[] }) {
  const [state, formAction] = useFormState(addCustomerVehicleAction.bind(null, customerId), initialState);
  const keepInput = useKeepInputOnError(state);
  const [removing, startRemoving] = useTransition();

  const remove = (id: string) =>
    startRemoving(async () => {
      const result = await removeCustomerVehicleAction(id, customerId);
      if (result.error) toast.error(result.error);
      else toast.success(result.success);
    });

  return (
    <section aria-labelledby="customer-vehicles" className="max-w-3xl rounded-lg border border-border bg-card p-4">
      <h2 id="customer-vehicles" className="text-sm font-semibold">Veículos</h2>
      {vehicles.length ? (
        <ul className="mt-2 divide-y divide-border">
          {vehicles.map((vehicle) => (
            <li key={vehicle.id} className="flex items-center gap-3 py-2">
              <span className="font-mono text-sm font-semibold">{vehicle.plate}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{vehicle.model}</span>
              <ConfirmDialog
                trigger={
                  <Button type="button" variant="ghost" size="icon" disabled={removing} aria-label={`Remover o veículo ${vehicle.plate}`}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                }
                title={`Remover o veículo ${vehicle.plate}?`}
                confirmLabel="Remover"
                destructive
                onConfirm={() => remove(vehicle.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Nenhum veículo cadastrado.</p>
      )}
      <form action={formAction} onReset={keepInput} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input name="plate" required maxLength={8} placeholder="Placa" aria-label="Placa do veículo" className="uppercase placeholder:normal-case sm:w-36" />
        <Input name="model" maxLength={60} placeholder="Modelo e cor (opcional)" aria-label="Modelo do veículo" className="sm:flex-1" />
        <SubmitButton state={state} pendingLabel="Salvando..." className="w-full sm:w-auto">
          Adicionar
        </SubmitButton>
      </form>
      <div className="mt-2">
        <FormMessage state={state} />
      </div>
    </section>
  );
}
