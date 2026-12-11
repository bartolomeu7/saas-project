"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import type { ActionResult } from "@/lib/auth/actions";
import { isUuid } from "@/lib/booking/validate";
import { parseMoneyInput } from "@/lib/parse-money";
import { cleanText } from "@/lib/validations/common";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? cleanText(value).trim() : "");

/** Dono e administrador: liga o catálogo, o endereço, o WhatsApp, a taxa de entrega e a cor. O banco confere o papel. */
export async function saveCatalogSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const feeType = text(formData.get("feeType"));
  const rawFee = text(formData.get("feeValue"));
  const fee = rawFee ? parseMoneyInput(rawFee) : 0;
  if (feeType === "fixed" && fee === null) return { error: "Informe o valor da taxa de entrega (ex.: 7,50)." };

  const names = formData.getAll("neighborhoodName").map(text);
  const fees = formData.getAll("neighborhoodFee").map(text);
  const neighborhoods: { name: string; fee: string }[] = [];
  for (const [index, name] of names.entries()) {
    const value = parseMoneyInput(fees[index]);
    if (!name && !fees[index]) continue;
    if (!name || value === null) return { error: "Cada bairro precisa de nome e valor." };
    neighborhoods.push({ name, fee: value.toFixed(2) });
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("save_catalog_settings", {
    p_enabled: text(formData.get("enabled")) === "on",
    p_slug: text(formData.get("slug")).toLowerCase(),
    p_whatsapp: text(formData.get("whatsapp")),
    p_delivery_fee_type: feeType,
    p_delivery_fee_value: feeType === "fixed" ? (fee ?? 0) : 0,
    p_neighborhoods: neighborhoods,
    p_background: text(formData.get("background")) || null,
  });
  if (error) return { error: error.message || "Não foi possível salvar." };

  revalidatePath("/app/configuracoes/catalogo");
  return { success: "Catálogo salvo." };
}

/** Marca como vistos os pedidos até agora (um só ou todos). */
export async function markCatalogOrdersSeenAction(orderId: string | null): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current || (orderId !== null && !isUuid(orderId))) return { error: "Pedido inválido." };
  const supabase = await createSessionClient();
  let query = supabase.from("catalog_orders").update({ seen_at: new Date().toISOString() }).eq("company_id", current.company.id).is("seen_at", null);
  if (orderId) query = query.eq("id", orderId);
  const { error } = await query;
  if (error) return { error: "Não foi possível marcar como visto." };
  revalidatePath("/app/pedidos");
  return { success: "Marcado como visto." };
}
