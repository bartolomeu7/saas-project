"use server";

import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { can } from "@/lib/permissions/matrix";
import { getCurrentUser } from "@/lib/auth/session";
import { productSchema, stockAdjustmentSchema } from "@/lib/validations/product";
import { unitFractionError } from "@/lib/validations/common";
import { writeAuditLog } from "@/lib/audit/log";
import { adjustProductStock } from "@/lib/products/stock";
import { NO_PROMO, parsePromo, type PromoFields } from "@/lib/catalog/promo";
import { AUDIT_ACTIONS } from "@/types/audit";
import type { ActionResult } from "@/lib/auth/actions";

/**
 * "accepts" = oferece adicionais; "addon" = é um adicional; qualquer outro valor = produto comum. Nunca os dois.
 * Só owner/admin definem (como o controle de estoque) e só quando o campo veio no formulário: quem não vê o campo não apaga o papel.
 * Adicional não controla estoque (o banco também recusa), então "addon" força tracks_stock = false.
 */
function addonFlags(formData: FormData, canSet: boolean) {
  if (!canSet || !formData.has("addonRole")) return null;
  const role = formData.get("addonRole");
  return { is_addon: role === "addon", accepts_addons: role === "accepts" };
}

function parseProductForm(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    categoryId: formData.get("categoryId"),
    sku: formData.get("sku"),
    barcode: formData.get("barcode"),
    description: formData.get("description"),
    unit: formData.get("unit") || "un",
    costPrice: formData.get("costPrice") || "0",
    salePrice: formData.get("salePrice") || "0",
    stockQuantity: formData.get("stockQuantity") || "0",
    minimumStock: formData.get("minimumStock") || "0",
    status: formData.get("status") || "active",
  });
}

/**
 * Confirma que a categoria informada (se houver) pertence à empresa
 * atual. A foreign key sozinha não garante isso — ela só exige que a
 * categoria exista em algum lugar, não que seja da mesma empresa.
 */
async function assertCategoryBelongsToCompany(
  supabase: Awaited<ReturnType<typeof createSessionClient>>,
  companyId: string,
  categoryId: string | null
): Promise<boolean> {
  if (!categoryId) return true;

  const { data, error } = await supabase
    .from("product_categories")
    .select("id")
    .eq("id", categoryId)
    .eq("company_id", companyId)
    .maybeSingle();

  return !error && !!data;
}

export async function createProductAction(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = parseProductForm(formData);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const fraction = unitFractionError(parsed.data.unit, parsed.data.stockQuantity, parsed.data.minimumStock);
  if (fraction) return { error: fraction };

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();

  const categoryValid = await assertCategoryBelongsToCompany(
    supabase,
    current.company.id,
    parsed.data.categoryId
  );
  if (!categoryValid) {
    return { error: "Categoria inválida." };
  }

  // Matriz de permissões: só owner/admin decidem se o produto controla estoque (o banco também recusa); funcionário cadastra controlando.
  const canControlStock = can(current.role, "stock.adjust");
  const addon = addonFlags(formData, canControlStock);
  const tracksStock = !addon?.is_addon && (!canControlStock || formData.get("tracksStock") === "on");

  const { data, error } = await supabase
    .from("products")
    .insert({
      company_id: current.company.id,
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      sku: parsed.data.sku,
      barcode: parsed.data.barcode,
      description: parsed.data.description,
      unit: parsed.data.unit,
      // Matriz de permissões: funcionário define o preço de venda ao cadastrar, mas não o custo (fica 0).
      cost_price: can(current.role, "cost.view") ? parsed.data.costPrice : 0,
      sale_price: parsed.data.salePrice,
      stock_quantity: parsed.data.stockQuantity,
      minimum_stock: parsed.data.minimumStock,
      tracks_stock: tracksStock,
      status: parsed.data.status,
      show_in_catalog: formData.get("showInCatalog") === "on",
      ...addon,
    })
    .select("id")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { error: "Já existe um produto com esse SKU ou código de barras." };
    }
    return { error: "Não foi possível salvar o produto. Tente novamente." };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "product",
    entityId: data.id,
    action: AUDIT_ACTIONS.PRODUCT_CREATED,
    metadata: { name: parsed.data.name, ...(tracksStock ? {} : { tracks_stock: false }) },
  });

  revalidatePath("/app");
  revalidatePath("/app/produtos");
  await flash("Produto cadastrado.");
  redirect(`/app/produtos/${data.id}`);
}

export async function updateProductAction(
  id: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = parseProductForm(formData);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const fraction = unitFractionError(parsed.data.unit, parsed.data.minimumStock);
  if (fraction) return { error: fraction };

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();

  const categoryValid = await assertCategoryBelongsToCompany(
    supabase,
    current.company.id,
    parsed.data.categoryId
  );
  if (!categoryValid) {
    return { error: "Categoria inválida." };
  }

  // Só owner/admin mexem em "controlar estoque" (o banco também recusa); o valor antigo entra no histórico quando muda.
  const canControlStock = can(current.role, "stock.adjust");
  const addon = addonFlags(formData, canControlStock);
  const tracksStock = !addon?.is_addon && formData.get("tracksStock") === "on";
  const previousTracksStock = canControlStock
    ? (await supabase.from("products").select("tracks_stock").eq("id", id).eq("company_id", current.company.id).maybeSingle()).data?.tracks_stock
    : undefined;

  // Promoção no catálogo online: só owner/admin (o banco também recusa) e só quando o bloco veio no formulário (quem não o vê não apaga a promoção).
  // Adicional não tem promoção. O fim já gravado entra na conferência para uma promoção encerrada não travar outras edições.
  let promo: PromoFields | null = null;
  if (can(current.role, "pricing.edit") && formData.has("promoPrice")) {
    const { data: stored } = await supabase.from("products").select("promo_ends_at").eq("id", id).eq("company_id", current.company.id).maybeSingle();
    const result = parsePromo(
      { price: String(formData.get("promoPrice") ?? ""), from: String(formData.get("promoFrom") ?? ""), until: String(formData.get("promoUntil") ?? "") },
      parsed.data.salePrice,
      Date.now(),
      stored?.promo_ends_at ?? null
    );
    if ("error" in result) return { error: result.error };
    promo = result.value;
  }
  if (addon?.is_addon && can(current.role, "pricing.edit")) promo = NO_PROMO;

  const { data: updatedRows, error } = await supabase
    .from("products")
    .update({
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      sku: parsed.data.sku,
      barcode: parsed.data.barcode,
      description: parsed.data.description,
      unit: parsed.data.unit,
      // Matriz de permissões: só owner/admin alteram preço e custo de um item já cadastrado (trigger no banco também exige).
      ...(can(current.role, "pricing.edit")
        ? { cost_price: parsed.data.costPrice, sale_price: parsed.data.salePrice }
        : {}),
      // stock_quantity NUNCA é escrito por aqui, de propósito: o campo é
      // só leitura no formulário de edição, mas mesmo que alguém reative
      // manualmente o input (devtools) e envie outro valor, ele é
      // ignorado — o único caminho de escrita para o estoque real é
      // adjustStockAction/adjustProductStock (histórico + auditoria).
      // Corrige o bug em que editar qualquer outro campo do cadastro
      // podia reverter silenciosamente uma baixa de estoque concorrente
      // (ex.: uma venda concluída enquanto a tela de edição estava aberta).
      minimum_stock: parsed.data.minimumStock,
      ...(canControlStock ? { tracks_stock: tracksStock } : {}),
      status: parsed.data.status,
      show_in_catalog: formData.get("showInCatalog") === "on",
      ...addon,
      ...promo,
    })
    // Redundante com a RLS de propósito (defesa em profundidade).
    .eq("id", id)
    .eq("company_id", current.company.id)
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return { error: "Já existe um produto com esse SKU ou código de barras." };
    }
    // baixar o preço de venda para menos que a promoção que já existe (o banco recusa)
    if (error.code === "23514" && error.message.includes("products_promo")) {
      return { error: "O preço promocional precisa ser menor que o preço de venda. Ajuste ou apague a promoção." };
    }
    return { error: "Não foi possível salvar as alterações. Tente novamente." };
  }

  if (!updatedRows || updatedRows.length === 0) {
    return { error: "Produto não encontrado. O cadastro pode ter sido removido ou ser de outra empresa." };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "product",
    entityId: id,
    action: AUDIT_ACTIONS.PRODUCT_UPDATED,
    metadata: {
      name: parsed.data.name,
      status: parsed.data.status,
      ...(previousTracksStock !== undefined && previousTracksStock !== tracksStock ? { tracks_stock: { from: previousTracksStock, to: tracksStock } } : {}),
    },
  });

  revalidatePath("/app");
  revalidatePath("/app/produtos");
  revalidatePath(`/app/produtos/${id}`);
  await flash("Produto atualizado.");
  redirect(`/app/produtos/${id}`);
}

export async function deactivateProductAction(id: string): Promise<void> {
  const current = await getCurrentCompany();
  if (!current) return;

  const supabase = await createSessionClient();
  await supabase
    .from("products")
    .update({ status: "inactive" })
    .eq("id", id)
    .eq("company_id", current.company.id);

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "product",
    entityId: id,
    action: AUDIT_ACTIONS.PRODUCT_DEACTIVATED,
  });

  revalidatePath("/app");
  revalidatePath("/app/produtos");
  revalidatePath(`/app/produtos/${id}`);
  await flash("Produto desativado.");
  redirect("/app/produtos");
}

export async function reactivateProductAction(id: string): Promise<void> {
  const current = await getCurrentCompany();
  if (!current) return;

  const supabase = await createSessionClient();
  await supabase
    .from("products")
    .update({ status: "active" })
    .eq("id", id)
    .eq("company_id", current.company.id);

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "product",
    entityId: id,
    action: AUDIT_ACTIONS.PRODUCT_ACTIVATED,
  });

  revalidatePath("/app");
  revalidatePath("/app/produtos");
  revalidatePath(`/app/produtos/${id}`);
  await flash("Produto reativado.");
  redirect(`/app/produtos/${id}`);
}

export async function adjustStockAction(
  id: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = stockAdjustmentSchema.safeParse({
    newQuantity: formData.get("newQuantity"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  const supabase = await createSessionClient();

  const { data: product } = await supabase.from("products").select("unit, tracks_stock").eq("id", id).eq("company_id", current.company.id).maybeSingle();
  if (product && !product.tracks_stock) return { error: "Este produto não controla estoque. Ligue \"Controlar estoque\" no cadastro para ajustar o saldo." };
  const fraction = unitFractionError(product?.unit ?? "", parsed.data.newQuantity);
  if (fraction) return { error: fraction };

  const result = await adjustProductStock({
    supabase,
    productId: id,
    newQuantity: parsed.data.newQuantity,
    reason: parsed.data.reason,
  });

  if (result.error) {
    return { error: result.error };
  }

  revalidatePath("/app");
  revalidatePath("/app/produtos");
  revalidatePath(`/app/produtos/${id}`);
  await flash("Estoque ajustado.");
  redirect(`/app/produtos/${id}`);
}
