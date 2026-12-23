"use server";

import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { getCurrentOpenCashRegister } from "@/lib/cash-register/queries";
import {
  addSaleItemSchema,
  addSalePaymentSchema,
  cancelSaleSchema,
  updateDraftSaleSchema,
  updateSaleItemSchema,
} from "@/lib/validations/sale";
import { writeAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/types/audit";
import {
  listAddonsForSale,
  searchCustomersForSale,
  searchProductsForSale,
  searchServicesForSale,
} from "@/lib/sales/queries";
import type { ActionResult } from "@/lib/auth/actions";
import type { Database } from "@/types/supabase";
import type { AddonPick, CustomerPick, ProductPick, ServicePick } from "@/types/sale";
import { withAddons } from "@/lib/sales/addons";
import {
  round2,
  ROUNDING_TOLERANCE,
  LOYALTY_DISCOUNT_EXCEEDS_SUBTOTAL_ERROR,
  recalculateSaleTotals,
  paidAboveTotalMessage,
} from "@/lib/sales/totals";
import { loyaltyDiscountRuleBroken, loyaltyPercentError } from "@/lib/sales/loyalty-cap";
import { getLoyaltySettings } from "@/lib/loyalty/queries";
import { formatQuantity } from "@/lib/products/stock-labels";
import { cap, nouns } from "@/config/niche-labels";

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Garante que a venda existe, pertence à empresa e está em rascunho. */
async function getDraftSaleOrError(
  supabase: SupabaseClient<Database>,
  companyId: string,
  saleId: string
): Promise<
  | { error: string }
  | {
      sale: {
        id: string;
        status: string;
        subtotal: number;
        customer_id: string | null;
        loyalty_points_redeemed: number;
        loyalty_discount_amount: number;
      };
    }
> {
  const { data: sale } = await supabase
    .from("sales")
    .select("id, status, subtotal, customer_id, loyalty_points_redeemed, loyalty_discount_amount")
    .eq("id", saleId)
    .eq("company_id", companyId)
    .maybeSingle();

  if (!sale) {
    return { error: "Venda não encontrada." };
  }
  if (sale.status !== "draft") {
    return { error: "Só é possível alterar uma venda enquanto ela está em rascunho." };
  }
  return { sale };
}

/**
 * Buscas leves para os pickers de produto/serviço/cliente na tela de
 * montagem da venda — chamadas diretamente do client component (Server
 * Actions podem ser invocadas como funções normais, não só via form).
 * Sempre reconfirmam a empresa atual no servidor, nunca aceitam
 * companyId do cliente.
 */
export async function searchProductsAction(query: string): Promise<ProductPick[]> {
  const current = await getCurrentCompany();
  if (!current) return [];
  return searchProductsForSale(current.company.id, query);
}

export async function listAddonsAction(): Promise<AddonPick[]> {
  const current = await getCurrentCompany();
  if (!current) return [];
  return listAddonsForSale(current.company.id);
}

export async function searchServicesAction(query: string): Promise<ServicePick[]> {
  const current = await getCurrentCompany();
  if (!current) return [];
  return searchServicesForSale(current.company.id, query);
}

export async function searchCustomersAction(query: string): Promise<CustomerPick[]> {
  const current = await getCurrentCompany();
  if (!current) return [];
  return searchCustomersForSale(current.company.id, query);
}

/**
 * Telas que mudam quando uma venda é concluída ou cancelada (estoque, caixa, financeiro, agenda, relatórios, clientes):
 * todas precisam ser atualizadas, senão o navegador mostra a versão antiga até a próxima visita.
 */
function revalidateSaleReflections(saleId: string): void {
  for (const path of ["/app", "/app/vendas", "/app/produtos", "/app/estoque", "/app/caixa", "/app/financeiro", "/app/agenda", "/app/clientes", "/app/relatorios"]) {
    revalidatePath(path);
  }
  revalidatePath(`/app/vendas/${saleId}`);
}

/** Cria uma venda em rascunho (venda balcão, sem cliente e sem itens) e leva para o construtor. */
export async function createSaleAction(_formData: FormData): Promise<void> {
  const current = await getCurrentCompany();
  if (!current) {
    redirect("/app/vendas");
  }

  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("sales")
    .insert({ company_id: current.company.id, user_id: user.id })
    .select("id")
    .single();

  if (error || !data) {
    redirect("/app/vendas");
  }

  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user.id,
    entityType: "sale",
    entityId: data.id,
    action: AUDIT_ACTIONS.SALE_CREATED,
  });

  revalidatePath("/app/vendas");
  redirect(`/app/vendas/${data.id}`);
}

/**
 * Atualiza campos de uma venda em rascunho: cliente e/ou desconto
 * global. Só altera os campos realmente presentes no FormData — permite
 * que o picker de cliente e o campo de desconto submetam
 * independentemente sem precisar reenviar tudo.
 */
export async function updateDraftSaleAction(
  saleId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const guard = await getDraftSaleOrError(supabase, current.company.id, saleId);
  if ("error" in guard) {
    return { error: guard.error };
  }

  const updates: { customer_id?: string | null; discount_amount?: number } = {};

  if (formData.has("customerId")) {
    const parsed = updateDraftSaleSchema.pick({ customerId: true }).safeParse({
      customerId: formData.get("customerId"),
    });
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Cliente inválido." };
    }

    // Trocar ou remover o cliente de uma venda com resgate de pontos ativo
    // deixaria o desconto de fidelidade "órfão" (pontos já debitados de um
    // cliente que deixou de ser o desta venda). Reselecionar o MESMO
    // cliente (no-op) continua permitido mesmo com resgate ativo.
    if (
      guard.sale.loyalty_points_redeemed > 0 &&
      parsed.data.customerId !== guard.sale.customer_id
    ) {
      return {
        error: "Remova o uso de pontos antes de alterar o cliente desta venda.",
      };
    }

    if (parsed.data.customerId) {
      const { data: customer } = await supabase
        .from("customers")
        .select("id")
        .eq("id", parsed.data.customerId)
        .eq("company_id", current.company.id)
        .maybeSingle();
      if (!customer) {
        return { error: "Cliente inválido." };
      }
    }
    updates.customer_id = parsed.data.customerId;
  }

  if (formData.has("discountAmount")) {
    const parsed = updateDraftSaleSchema.pick({ discountAmount: true }).safeParse({
      discountAmount: formData.get("discountAmount"),
    });
    if (!parsed.success || parsed.data.discountAmount === undefined) {
      return { error: parsed.error?.issues[0]?.message ?? "Desconto inválido." };
    }
    // O valor deste campo é só o desconto MANUAL — nunca sobrescreve
    // loyalty_discount_amount. A soma dos dois nunca pode ultrapassar o
    // subtotal (mesma regra de recalculateSaleTotals, checada aqui também
    // porque este campo não passa por lá antes de ser gravado).
    const combined = round2(parsed.data.discountAmount + guard.sale.loyalty_discount_amount);
    if (combined > guard.sale.subtotal + ROUNDING_TOLERANCE) {
      return {
        error:
          guard.sale.loyalty_discount_amount > 0
            ? `O desconto manual somado ao desconto de fidelidade (${formatBRL(guard.sale.loyalty_discount_amount)}) não pode ultrapassar o subtotal da venda (${formatBRL(guard.sale.subtotal)}).`
            : "O desconto não pode ser maior que o subtotal da venda.",
      };
    }
    updates.discount_amount = parsed.data.discountAmount;
  }

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase
      .from("sales")
      .update(updates)
      .eq("id", saleId)
      .eq("company_id", current.company.id);
    if (error) {
      return { error: paidAboveTotalMessage(error) ?? "Não foi possível salvar as alterações. Tente novamente." };
    }
  }

  const recalculated = await recalculateSaleTotals(supabase, saleId, current.company.id);
  if (!recalculated.ok) {
    return { error: recalculated.error };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "sale",
    entityId: saleId,
    action: AUDIT_ACTIONS.SALE_UPDATED,
    metadata: updates,
  });

  revalidatePath(`/app/vendas/${saleId}`);
  const w = nouns(current.company.niche);
  return { success: `${cap(w.sale)} atualizad${w.g}.` };
}

/** Só as mensagens escritas por nós (raise exception) vão para a tela; erro interno do banco, não. */
function databaseMessage(error: { code?: string; message?: string }): string | null {
  return error.code === "P0001" && error.message ? error.message : null;
}

/** Quanto do produto já está em outras linhas da venda: o limite de estoque vale para a soma. */
async function quantityInSale(
  supabase: Awaited<ReturnType<typeof createSessionClient>>,
  saleId: string,
  productId: string,
  exceptItemId?: string
): Promise<number> {
  const { data } = await supabase.from("sale_items").select("id, quantity").eq("sale_id", saleId).eq("product_id", productId);
  return (data ?? []).reduce((sum, row) => (row.id === exceptItemId ? sum : sum + Number(row.quantity)), 0);
}

/**
 * Adiciona um item (produto ou serviço) a uma venda em rascunho. O
 * preço/custo NUNCA vem do formulário — sempre buscados no servidor a
 * partir do catálogo real no momento da adição, e então copiados
 * (snapshot) para o item.
 */
export async function addSaleItemAction(
  saleId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = addSaleItemSchema.safeParse({
    itemType: formData.get("itemType"),
    // ProductPicker/ServicePicker só enviam o id do tipo escolhido — a
    // chave do outro nunca é setada no FormData, e formData.get() de uma
    // chave ausente retorna null (não undefined). O schema aceita
    // string | undefined | "", mas nunca null, então isso sempre falhava
    // com o erro genérico de união do Zod ("Invalid input") antes de
    // chegar em qualquer validação de negócio. Normaliza aqui, no único
    // ponto de entrada, em vez de exigir que cada picker lembre de
    // mandar os dois campos.
    productId: formData.get("productId") ?? "",
    serviceId: formData.get("serviceId") ?? "",
    quantity: formData.get("quantity"),
    discountAmount: formData.get("discountAmount") || "0",
    addonIds: formData.getAll("addonIds"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const guard = await getDraftSaleOrError(supabase, current.company.id, saleId);
  if ("error" in guard) {
    return { error: guard.error };
  }

  let description: string;
  let unitPrice: number;
  let unitCost: number;

  if (parsed.data.itemType === "product") {
    // O .refine() do schema já garante productId preenchido quando
    // itemType === "product" — TypeScript não enxerga essa invariante.
    const { data: product } = await supabase
      .from("products")
      .select("id, name, sale_price, cost_price, status, stock_quantity, tracks_stock, accepts_addons")
      .eq("id", parsed.data.productId!)
      .eq("company_id", current.company.id)
      .maybeSingle();
    if (!product || product.status !== "active") {
      return { error: "Produto não encontrado ou inativo." };
    }
    // Validação de disponibilidade no momento de adicionar — não é uma
    // reserva de estoque (nada é debitado aqui; a baixa real e atômica
    // continua só em complete_sale) nem substitui a checagem final, só
    // evita montar/pagar uma venda inteira para só então descobrir falta
    // de estoque na conclusão.
    const inSale = product.tracks_stock ? await quantityInSale(supabase, saleId, product.id) : 0;
    if (product.tracks_stock && parsed.data.quantity + inSale > product.stock_quantity) {
      return {
        error:
          product.stock_quantity <= 0
            ? `"${product.name}" está sem estoque.`
            : `Estoque insuficiente para "${product.name}" (disponível: ${formatQuantity(product.stock_quantity)}${inSale > 0 ? `, já na venda: ${formatQuantity(inSale)}` : ""}).`,
      };
    }
    description = product.name;
    unitPrice = product.sale_price;
    unitCost = product.cost_price;
    // Adicionais: nome, preço e custo vêm do cadastro (o navegador só diz quais), todos da empresa, ativos e marcados como adicional.
    const addonIds = [...new Set(parsed.data.addonIds)];
    if (addonIds.length) {
      if (!product.accepts_addons) return { error: `"${product.name}" não aceita adicionais.` };
      const { data: addons } = await supabase
        .from("products")
        .select("id, name, sale_price, cost_price")
        .in("id", addonIds)
        .eq("company_id", current.company.id)
        .eq("is_addon", true)
        .eq("tracks_stock", false) // adicional não baixa estoque; o banco também recusa adicional com controle
        .eq("status", "active");
      if (!addons || addons.length !== addonIds.length) return { error: "Adicional não encontrado ou inativo." };
      const priced = withAddons(product, addonIds.map((id) => addons.find((addon) => addon.id === id)!));
      if ("error" in priced) return { error: priced.error };
      ({ description, unitPrice, unitCost } = priced);
    }
  } else {
    // Idem: .refine() garante serviceId preenchido quando itemType === "service".
    const { data: service } = await supabase
      .from("services")
      .select("id, name, sale_price, cost_price, status")
      .eq("id", parsed.data.serviceId!)
      .eq("company_id", current.company.id)
      .maybeSingle();
    if (!service || service.status !== "active") {
      return { error: "Serviço não encontrado ou inativo." };
    }
    description = service.name;
    unitPrice = service.sale_price;
    unitCost = service.cost_price;
  }

  // Mesmo produto lido de novo (leitor de código de barras): soma na linha que já existe, sem desconto próprio.
  // Só junta linha igual (mesmos adicionais, pois estão na descrição) e sem observação: a observação é de quem a escreveu.
  if (parsed.data.itemType === "product" && parsed.data.discountAmount === 0) {
    const { data: same } = await supabase
      .from("sale_items")
      .select("id, quantity, unit_price")
      .eq("sale_id", saleId)
      .eq("product_id", parsed.data.productId!)
      .eq("description", description)
      .is("note", null)
      .eq("discount_amount", 0)
      .limit(1)
      .maybeSingle();
    if (same) {
      const quantity = Number(same.quantity) + parsed.data.quantity;
      const subtotal = round2(quantity * Number(same.unit_price));
      const { data: sumRows, error: sumError } = await supabase
        .from("sale_items")
        .update({ quantity, subtotal, total_amount: subtotal })
        .eq("id", same.id)
        .eq("sale_id", saleId)
        .eq("quantity", same.quantity) // só grava se ninguém mexeu na linha desde a leitura
        .select("id");
      if (sumError) return { error: "Não foi possível adicionar o item. Tente novamente." };
      if (!sumRows?.length) return { error: "Este item foi alterado ao mesmo tempo. Tente adicionar de novo." };
      const recalculatedSum = await recalculateSaleTotals(supabase, saleId, current.company.id);
      if (!recalculatedSum.ok) return { error: recalculatedSum.error };
      const sumUser = await getCurrentUser();
      await writeAuditLog(supabase, {
        companyId: current.company.id,
        actorUserId: sumUser?.id ?? null,
        entityType: "sale",
        entityId: saleId,
        action: AUDIT_ACTIONS.SALE_UPDATED,
        metadata: { itemAdded: description, itemType: "product", quantityAdded: parsed.data.quantity },
      });
      revalidatePath(`/app/vendas/${saleId}`);
      return { success: `"${description}" adicionado à ${nouns(current.company.niche).sale}.` };
    }
  }

  const grossSubtotal = round2(parsed.data.quantity * unitPrice);
  if (parsed.data.discountAmount > grossSubtotal) {
    return { error: "O desconto do item não pode ser maior que o subtotal do item." };
  }
  const totalAmount = round2(grossSubtotal - parsed.data.discountAmount);

  const { error: insertError } = await supabase.from("sale_items").insert({
    company_id: current.company.id,
    sale_id: saleId,
    item_type: parsed.data.itemType,
    product_id: parsed.data.itemType === "product" ? parsed.data.productId : null,
    service_id: parsed.data.itemType === "service" ? parsed.data.serviceId : null,
    description,
    quantity: parsed.data.quantity,
    unit_price: unitPrice,
    unit_cost: unitCost,
    discount_amount: parsed.data.discountAmount,
    subtotal: grossSubtotal,
    total_amount: totalAmount,
  });

  if (insertError) {
    return { error: "Não foi possível adicionar o item. Tente novamente." };
  }

  const recalculated = await recalculateSaleTotals(supabase, saleId, current.company.id);
  if (!recalculated.ok) {
    return { error: recalculated.error };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "sale",
    entityId: saleId,
    action: AUDIT_ACTIONS.SALE_UPDATED,
    metadata: { itemAdded: description, itemType: parsed.data.itemType },
  });

  revalidatePath(`/app/vendas/${saleId}`);
  return { success: `"${description}" adicionado à venda.` };
}

/** Altera quantidade, desconto e observação de um item já existente numa venda em rascunho. */
export async function updateSaleItemAction(
  saleId: string,
  itemId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = updateSaleItemSchema.safeParse({
    quantity: formData.get("quantity"),
    discountAmount: formData.get("discountAmount") || "0",
    note: formData.get("note") ?? undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const guard = await getDraftSaleOrError(supabase, current.company.id, saleId);
  if ("error" in guard) {
    return { error: guard.error };
  }

  const { data: item } = await supabase
    .from("sale_items")
    .select("unit_price, total_amount, item_type, product_id")
    .eq("id", itemId)
    .eq("sale_id", saleId)
    .maybeSingle();
  if (!item) {
    return { error: "Item não encontrado." };
  }

  if (item.item_type === "product" && item.product_id) {
    const { data: product } = await supabase
      .from("products")
      .select("name, stock_quantity, tracks_stock")
      .eq("id", item.product_id)
      .maybeSingle();
    const inOtherLines = product?.tracks_stock ? await quantityInSale(supabase, saleId, item.product_id, itemId) : 0;
    if (product?.tracks_stock && parsed.data.quantity + inOtherLines > product.stock_quantity) {
      return {
        error: `Estoque insuficiente para "${product.name}" (disponível: ${formatQuantity(product.stock_quantity)}).`,
      };
    }
  }

  const grossSubtotal = round2(parsed.data.quantity * item.unit_price);
  if (parsed.data.discountAmount > grossSubtotal) {
    return { error: "O desconto do item não pode ser maior que o subtotal do item." };
  }
  const totalAmount = round2(grossSubtotal - parsed.data.discountAmount);

  // Checagem antecipada (antes de gravar): evita persistir a alteração do
  // item e só depois rejeitar no recalculateSaleTotals, o que deixaria o
  // item já alterado com os totais da venda desatualizados até a próxima
  // mutação bem-sucedida. recalculateSaleTotals mantém a MESMA regra como
  // rede de segurança (ex.: corrida entre duas edições concorrentes).
  if (guard.sale.loyalty_discount_amount > 0) {
    const projectedSubtotal = round2(
      guard.sale.subtotal - Number(item.total_amount) + totalAmount
    );
    const settings = await getLoyaltySettings(current.company.id);
    const broken = loyaltyDiscountRuleBroken({
      projectedSubtotal,
      loyaltyDiscount: guard.sale.loyalty_discount_amount,
      maxRedeemPercent: settings?.maxRedeemPercentPerSale ?? null,
    });
    if (broken === "exceeds_subtotal") return { error: LOYALTY_DISCOUNT_EXCEEDS_SUBTOTAL_ERROR };
    if (broken === "exceeds_percent") return { error: loyaltyPercentError(settings?.maxRedeemPercentPerSale ?? null) };
  }

  const { error } = await supabase
    .from("sale_items")
    .update({
      quantity: parsed.data.quantity,
      discount_amount: parsed.data.discountAmount,
      subtotal: grossSubtotal,
      total_amount: totalAmount,
      note: parsed.data.note,
    })
    .eq("id", itemId)
    .eq("sale_id", saleId);

  if (error) {
    return { error: paidAboveTotalMessage(error) ?? "Não foi possível atualizar o item. Tente novamente." };
  }

  const recalculated = await recalculateSaleTotals(supabase, saleId, current.company.id);
  if (!recalculated.ok) {
    return { error: recalculated.error };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "sale",
    entityId: saleId,
    action: AUDIT_ACTIONS.SALE_UPDATED,
    metadata: { itemUpdated: itemId },
  });

  revalidatePath(`/app/vendas/${saleId}`);
  return { success: "Item atualizado." };
}

/**
 * Resultado de removeSaleItemAction — desde a Etapa 1D.6A a action deixou
 * de ser fire-and-forget (Promise<void>): remover um item pode ser
 * legitimamente rejeitado (desconto de fidelidade maior que o novo
 * subtotal) e isso precisa chegar até o usuário, nunca falhar em silêncio.
 */
export type RemoveSaleItemResult = { ok: true } | { ok: false; error: string };

/**
 * Remove um item de uma venda em rascunho. A RLS só permite este DELETE
 * quando a venda-pai está em `draft` (ver migration 008) — a checagem
 * de status aqui é defesa em profundidade, a garantia real é do banco.
 */
export async function removeSaleItemAction(
  saleId: string,
  itemId: string
): Promise<RemoveSaleItemResult> {
  const current = await getCurrentCompany();
  if (!current) {
    return { ok: false, error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const guard = await getDraftSaleOrError(supabase, current.company.id, saleId);
  if ("error" in guard) {
    revalidatePath(`/app/vendas/${saleId}`);
    return { ok: false, error: guard.error };
  }

  // Checagem antecipada (antes de excluir): remover o item primeiro e só
  // depois rejeitar no recalculateSaleTotals apagaria o item sem
  // possibilidade de desfazer o DELETE — pior que rejeitar a alteração de
  // quantidade (updateSaleItemAction), onde a linha do item ainda existe.
  // recalculateSaleTotals mantém a mesma regra como rede de segurança.
  if (guard.sale.loyalty_discount_amount > 0) {
    const { data: item } = await supabase
      .from("sale_items")
      .select("total_amount")
      .eq("id", itemId)
      .eq("sale_id", saleId)
      .maybeSingle();
    if (item) {
      const projectedSubtotal = round2(guard.sale.subtotal - Number(item.total_amount));
      const settings = await getLoyaltySettings(current.company.id);
      const broken = loyaltyDiscountRuleBroken({
        projectedSubtotal,
        loyaltyDiscount: guard.sale.loyalty_discount_amount,
        maxRedeemPercent: settings?.maxRedeemPercentPerSale ?? null,
      });
      if (broken === "exceeds_subtotal") return { ok: false, error: LOYALTY_DISCOUNT_EXCEEDS_SUBTOTAL_ERROR };
      if (broken === "exceeds_percent") return { ok: false, error: loyaltyPercentError(settings?.maxRedeemPercentPerSale ?? null) };
    }
  }

  const { error: deleteError } = await supabase
    .from("sale_items")
    .delete()
    .eq("id", itemId)
    .eq("sale_id", saleId)
    .eq("company_id", current.company.id);

  if (deleteError) {
    console.error("[removeSaleItemAction] falha ao remover item", { saleId, itemId, deleteError });
    revalidatePath(`/app/vendas/${saleId}`);
    return { ok: false, error: paidAboveTotalMessage(deleteError) ?? "Não foi possível remover o item. Tente novamente." };
  }

  const recalculated = await recalculateSaleTotals(supabase, saleId, current.company.id);
  if (!recalculated.ok) {
    // O item já foi excluído (delete já comitado) — mesma limitação
    // pré-existente de add/updateSaleItemAction (a escrita do item e o
    // recálculo dos totais não são uma única transação). A checagem
    // antecipada acima cobre o caso normal; isto só é alcançado numa
    // corrida real entre duas requisições concorrentes.
    console.error("[removeSaleItemAction] falha ao recalcular totais", { saleId, itemId });
    revalidatePath(`/app/vendas/${saleId}`);
    return { ok: false, error: recalculated.error };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "sale",
    entityId: saleId,
    action: AUDIT_ACTIONS.SALE_UPDATED,
    metadata: { itemRemoved: itemId },
  });

  revalidatePath(`/app/vendas/${saleId}`);
  return { ok: true };
}

/** Registra um pagamento para a venda. Não permite pagamento em venda cancelada. */
export async function addSalePaymentAction(
  saleId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = addSalePaymentSchema.safeParse({
    method: formData.get("method"),
    amount: formData.get("amount"),
    notes: formData.get("notes"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  // Dinheiro com o caixa fechado: se a empresa USA o caixa (já abriu algum), o valor ficaria fora dele sem ninguém notar.
  // Pede confirmação explícita (registrada na auditoria); empresa que nunca usou o caixa segue sem bloqueio.
  const supabase = await createSessionClient();
  const outsideCash = parsed.data.method === "cash" && formData.get("confirmOutsideCash") === "1";
  if (parsed.data.method === "cash" && !outsideCash) {
    const [openRegister, { count: registersEver }] = await Promise.all([
      getCurrentOpenCashRegister(current.company.id),
      supabase.from("cash_registers").select("id", { count: "exact", head: true }).eq("company_id", current.company.id),
    ]);
    if (!openRegister && (registersEver ?? 0) > 0) {
      return {
        error: "O caixa está fechado. Abra o caixa para esse dinheiro entrar nele, ou registre mesmo assim, fora do caixa.",
        code: "cash-closed",
      };
    }
  }

  // A RPC add_sale_payment (migration 041) valida venda/empresa, bloqueia
  // venda cancelada, confere o saldo sob lock da linha da venda (sem corrida
  // entre pagamentos concorrentes) e grava pagamento + auditoria juntos. O
  // papel `authenticated` não tem INSERT direto em sale_payments.
  const { error: paymentError } = await supabase.rpc("add_sale_payment", {
    p_sale_id: saleId,
    p_method: parsed.data.method,
    p_amount: parsed.data.amount,
    p_notes: parsed.data.notes ?? undefined,
  });

  if (paymentError) {
    return { error: paymentError.message || "Não foi possível registrar o pagamento. Tente novamente." };
  }

  revalidatePath(`/app/vendas/${saleId}`);

  // Dinheiro sem caixa aberto não entra na gaveta: diz isso claramente e, quando foi confirmado, deixa rastro na auditoria.
  if (parsed.data.method === "cash") {
    const openRegister = await getCurrentOpenCashRegister(current.company.id);
    if (!openRegister) {
      if (outsideCash) {
        const user = await getCurrentUser();
        await writeAuditLog(supabase, {
          companyId: current.company.id,
          actorUserId: user?.id ?? null,
          entityType: "sale",
          entityId: saleId,
          action: AUDIT_ACTIONS.SALE_UPDATED,
          metadata: { paymentOutsideCash: true, amount: parsed.data.amount },
        });
      }
      return { success: "Pagamento registrado FORA do caixa: não há caixa aberto, então esse dinheiro não entrou nele." };
    }
  }
  return { success: "Pagamento registrado." };
}

/**
 * Conclui a venda chamando a função transacional complete_sale no
 * banco — toda validação de estoque, recálculo de totais e baixa
 * atômica de estoque acontece lá, nunca aqui. A mensagem de erro do
 * Postgres já é escrita para o usuário final (ver migration 008).
 */
export async function completeSaleAction(
  saleId: string,
  _prevState: ActionResult,
  _formData: FormData
): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("complete_sale", { p_sale_id: saleId });

  if (error) {
    return {
      error:
        databaseMessage(error) ??
        "Não foi possível concluir a venda. Verifique os itens e tente novamente.",
    };
  }

  revalidateSaleReflections(saleId);
  const w = nouns(current.company.niche);
  const message = `${cap(w.sale)} concluíd${w.g} com sucesso.`;
  await flash(message);
  return { success: message };
}

/** Conclui a venda em rascunho como cortesia: baixa o estoque e não cobra nada. O banco repete a regra de papel. */
export async function completeSaleAsCourtesyAction(
  saleId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const reason = String(formData.get("courtesyReason") ?? "").trim();
  if (reason.length < 3 || reason.length > 200) return { error: "Informe o motivo da cortesia (de 3 a 200 letras)." };

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("complete_sale_as_courtesy", { p_sale_id: saleId, p_reason: reason });
  if (error) return { error: databaseMessage(error) ?? "Não foi possível registrar a cortesia." };

  revalidateSaleReflections(saleId);
  const w = nouns(current.company.niche);
  const message = `${cap(w.sale)} concluíd${w.g} como cortesia.`;
  await flash(message);
  return { success: message };
}

/**
 * Cancela a venda chamando a função transacional cancel_sale no banco —
 * validação de permissão (owner/admin sempre; employee só a própria) e
 * restauração de estoque acontecem lá.
 */
export async function cancelSaleAction(
  saleId: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = cancelSaleSchema.safeParse({ reason: formData.get("reason") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Informe o motivo do cancelamento." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("cancel_sale", {
    p_sale_id: saleId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { error: error.message || "Não foi possível cancelar a venda." };
  }

  revalidateSaleReflections(saleId);
  const w = nouns(current.company.niche);
  const message = `${cap(w.sale)} cancelad${w.g}. O estoque foi restaurado quando aplicável.`;
  await flash(message);
  return { success: message };
}

/** Desfaz um pagamento de uma venda em rascunho: fica como estornado e o Financeiro/Caixa recebem o inverso. */
export async function removeSalePaymentAction(saleId: string, paymentId: string): Promise<{ error?: string }> {
  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("remove_draft_sale_payment", { p_payment_id: paymentId });

  revalidatePath(`/app/vendas/${saleId}`);
  if (error) return { error: error.message || "Não foi possível remover o pagamento." };
  revalidatePath("/app/caixa");
  revalidatePath("/app/financeiro");
  await flash("Pagamento removido.");
  return {};
}

/** Descarta um rascunho sem pagamentos (fica registrado como cancelado; o estoque não é tocado). */
export async function discardDraftSaleAction(saleId: string): Promise<{ error?: string }> {
  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("discard_draft_sale", { p_sale_id: saleId });
  if (error) return { error: error.message || "Não foi possível descartar o rascunho." };

  revalidatePath("/app");
  revalidatePath("/app/vendas");
  await flash("Rascunho descartado.");
  redirect("/app/vendas");
}
