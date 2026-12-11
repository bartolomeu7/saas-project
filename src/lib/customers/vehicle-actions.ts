"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/auth/actions";
import { getCurrentCompany } from "@/lib/companies/queries";
import { normalizePlate } from "@/lib/customers/plate";
import { createSessionClient } from "@/lib/supabase/server";
import { cleanText } from "@/lib/validations/common";

const NO_COMPANY = "Nenhuma empresa encontrada para o usuário atual.";

/** A empresa vem da sessão; a RLS confere que o cliente é dela. */
export async function addCustomerVehicleAction(customerId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current) return { error: NO_COMPANY };

  const plate = normalizePlate(String(formData.get("plate") ?? ""));
  if (plate.length !== 7) return { error: "A placa deve ter 7 letras e números (ex.: ABC1D23)." };
  const model = cleanText(String(formData.get("model") ?? "")).replace(/\s+/g, " ").trim();
  if (model.length > 60) return { error: "O modelo deve ter no máximo 60 caracteres." };

  const supabase = await createSessionClient();
  const { error } = await supabase
    .from("customer_vehicles")
    .insert({ company_id: current.company.id, customer_id: customerId, plate, model: model || null });
  if (error) {
    if (error.code === "23505") return { error: "Esta placa já está na ficha deste cliente." };
    return { error: "Não foi possível salvar o veículo. Tente novamente." };
  }

  revalidatePath(`/app/clientes/${customerId}`);
  return { success: "Veículo salvo." };
}

export async function removeCustomerVehicleAction(vehicleId: string, customerId: string): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current) return { error: NO_COMPANY };

  const supabase = await createSessionClient();
  const { error } = await supabase.from("customer_vehicles").delete().eq("id", vehicleId).eq("company_id", current.company.id);
  if (error) return { error: "Não foi possível remover o veículo. Tente novamente." };

  revalidatePath(`/app/clientes/${customerId}`);
  return { success: "Veículo removido." };
}
