"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { connectionHash } from "@/lib/booking/public";
import { cleanBookingName, isUuid, MAX_FILL_MS, MIN_FILL_MS, normalizeBookingPhone } from "@/lib/booking/validate";
import { priceChangedMessage } from "@/lib/catalog/promo";
import { catalogError, isCatalogSlug, money, orderMessage, parseCart, whatsappLink, type OrderSummary } from "@/lib/catalog/order";

export interface CatalogOrderState {
  error?: string;
  order?: { number: number; total: number; whatsappUrl: string | null };
  /** O preço mudou depois que o cliente viu: a página deve se atualizar (os preços novos já vêm do servidor). */
  refresh?: boolean;
}

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

/** Pedido do cliente final. O pedido é gravado primeiro; o link do WhatsApp é só uma confirmação extra. */
export async function submitCatalogOrderAction(_prev: CatalogOrderState, formData: FormData): Promise<CatalogOrderState> {
  // Campo-isca: o visitante não o vê; quem preenche é robô.
  if (text(formData.get("website"))) return { error: catalogError("error") };

  const slug = text(formData.get("slug"));
  const elapsed = Date.now() - Number(text(formData.get("openedAt")));
  if (!Number.isFinite(elapsed) || elapsed > MAX_FILL_MS) return { error: "A página ficou aberta por muito tempo. Atualize e monte o pedido de novo." };
  if (elapsed < MIN_FILL_MS) return { error: "Aguarde um instante e envie de novo." };

  const items = parseCart(text(formData.get("items")));
  if (!isCatalogSlug(slug) || !items) return { error: catalogError("invalid") };
  if (items.length === 0) return { error: catalogError("empty") };

  const name = cleanBookingName(text(formData.get("name")));
  const phone = normalizeBookingPhone(text(formData.get("phone")));
  const neighborhoodId = text(formData.get("neighborhoodId"));
  const payment = text(formData.get("payment"));
  if (!name || !phone) return { error: catalogError("invalid") };
  if (!payment) return { error: "Escolha a forma de pagamento." };
  if (text(formData.get("consent")) !== "on") return { error: catalogError("consent") };

  const { data, error } = await createAdminClient().rpc("public_catalog_order", {
    p_slug: slug,
    p_items: items,
    p_name: name,
    p_phone: phone,
    p_address: {
      street: text(formData.get("street")),
      number: text(formData.get("number")),
      neighborhood: text(formData.get("neighborhood")),
      complement: text(formData.get("complement")),
      reference: text(formData.get("reference")),
    },
    p_neighborhood_id: isUuid(neighborhoodId) ? neighborhoodId : null,
    p_payment: payment,
    p_consent: true,
    p_ip_hash: await connectionHash(),
  });
  const result = data as unknown as ({ ok?: boolean; code?: string; min?: string | number; whatsapp?: string | null; promo_ended?: string[]; changed?: string[] } & OrderSummary) | null;
  if (error || !result) {
    console.error("[catalogo] falha ao gravar o pedido:", error?.message ?? "sem resposta");
    return { error: catalogError("error") };
  }
  if (!result.ok && result.code === "price_changed") return { error: priceChangedMessage(result.promo_ended ?? [], result.changed ?? []), refresh: true };
  if (!result.ok) return { error: result.code === "min_order" ? `O pedido mínimo da loja é ${money(Number(result.min))} (sem a entrega).` : catalogError(result.code) };

  return {
    order: {
      number: result.number,
      total: Number(result.total),
      whatsappUrl: result.whatsapp ? whatsappLink(result.whatsapp, orderMessage(result)) : null,
    },
  };
}
