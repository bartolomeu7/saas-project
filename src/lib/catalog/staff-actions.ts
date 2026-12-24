"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import type { ActionResult } from "@/lib/auth/actions";
import { isUuid } from "@/lib/booking/validate";
import { isOrderStatus, ORDER_STATUS } from "@/lib/catalog/order";
import { REVIEW_REPLY_MAX } from "@/lib/catalog/reviews";
import { hasFractionOfCent, parseMoneyInput } from "@/lib/parse-money";
import type { Json } from "@/types/supabase";
import { cleanText } from "@/lib/validations/common";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? cleanText(value).trim() : "");

/** Dono e administrador: liga o catálogo, o endereço, o WhatsApp, a entrega, a cor, o estilo, as regras do pedido (horário, mínimo, pagamentos) e o "Sobre a loja" (tempo estimado, endereço). O banco confere o papel e cada regra. */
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

  const rawMin = text(formData.get("minOrder"));
  const minOrder = rawMin ? parseMoneyInput(rawMin) : 0;
  if (minOrder === null || hasFractionOfCent(rawMin) || minOrder > 10000) return { error: "Pedido mínimo: informe um valor de R$ 0,00 a R$ 10.000,00 (ex.: 25,00)." };
  const payments = formData.getAll("payment").map(text).filter(Boolean);
  if (payments.length === 0) return { error: "Marque pelo menos uma forma de pagamento." };
  // tempo estimado: os dois campos juntos ou nenhum (o banco confere de novo)
  const rawMinEta = text(formData.get("etaMin"));
  const rawMaxEta = text(formData.get("etaMax"));
  let eta: Json = null;
  if (rawMinEta || rawMaxEta) {
    const [min, max] = [Number(rawMinEta), Number(rawMaxEta)];
    if (!/^\d{1,3}$/.test(rawMinEta) || !/^\d{1,3}$/.test(rawMaxEta) || min < 1 || max < min || max > 600) return { error: "Tempo estimado: informe o mínimo e o máximo em minutos (de 1 a 600), com o máximo igual ou maior que o mínimo." };
    eta = { min, max };
  }
  // horário: lista de 7 dias em JSON (vazio = sem horário); o banco confere cada hora
  const rawHours = text(formData.get("hours"));
  let hours: Json = null;
  if (rawHours) {
    try {
      hours = JSON.parse(rawHours) as Json;
    } catch {
      return { error: "Horário inválido. Confira os dias e as horas." };
    }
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
    p_style: text(formData.get("style")) || null,
    p_store: { hours, accept_when_closed: text(formData.get("acceptClosed")) === "on", min_order: minOrder.toFixed(2), payment_methods: payments, eta, show_address: text(formData.get("showAddress")) === "on" },
  });
  if (error) return { error: error.message || "Não foi possível salvar." };

  revalidatePath("/app/configuracoes/catalogo");
  return { success: "Catálogo salvo." };
}

/** Avança um pedido para a etapa seguinte a `from`. Sem pedido: marca todos os novos como vistos. */
export async function advanceCatalogOrderAction(orderId: string | null, from: string): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current || !isOrderStatus(from) || (orderId === null ? from !== "novo" : !isUuid(orderId))) return { error: "Pedido inválido." };
  const to = ORDER_STATUS[from].next;
  if (!to) return { error: "Este pedido já foi concluído." };

  const supabase = await createSessionClient();
  // o filtro pela etapa de origem impede que um clique repetido (ou outra pessoa) pule uma etapa
  let query = supabase
    .from("catalog_orders")
    .update({ status: to, ...(from === "novo" && { seen_at: new Date().toISOString() }) })
    .eq("company_id", current.company.id)
    .eq("status", from);
  if (orderId) query = query.eq("id", orderId);
  const { data, error } = await query.select("id");
  if (error) return { error: "Não foi possível atualizar o pedido." };
  revalidatePath("/app/pedidos");
  if (orderId && !data?.length) return { error: "Este pedido já tinha mudado de etapa. Confira a tela." };
  return { success: "Pedido atualizado." };
}

/** Dono ou administrador: aprova, oculta e responde uma avaliação. A nota e o texto do cliente nunca mudam. status null = não muda; reply null = não muda, vazio = tira a resposta. */
export async function moderateReviewAction(reviewId: string, status: "approved" | "hidden" | null, reply: string | null): Promise<ActionResult> {
  if (!isUuid(reviewId) || (status !== null && status !== "approved" && status !== "hidden")) return { error: "Avaliação inválida." };
  const cleanReply = reply === null ? null : cleanText(reply).trim();
  if (cleanReply !== null && cleanReply.length > REVIEW_REPLY_MAX) return { error: `A resposta pode ter até ${REVIEW_REPLY_MAX} caracteres.` };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("moderate_catalog_review", { p_review: reviewId, p_status: status, p_reply: cleanReply });
  if (error) return { error: error.message || "Não foi possível salvar." };
  revalidatePath("/app/pedidos");
  return { success: "Avaliação atualizada." };
}
