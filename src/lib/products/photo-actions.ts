"use server";

import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import type { ActionResult } from "@/lib/auth/actions";
import { isUuid } from "@/lib/booking/validate";
import { MAX_LOGO_BYTES, MIN_LOGO_BYTES, sniffImageType } from "@/lib/validations/company-logo";

/** Foto do produto (catálogo online). A tela já reduz a imagem; aqui o tipo é conferido pelo conteúdo do arquivo. */
export async function saveProductPhotoAction(productId: string, formData: FormData): Promise<ActionResult> {
  const current = await getCurrentCompany();
  const file = formData.get("photo");
  if (!current || !isUuid(productId) || !(file instanceof File)) return { error: "Escolha uma imagem." };
  if (file.size > MAX_LOGO_BYTES || file.size < MIN_LOGO_BYTES) return { error: "A imagem precisa ter até 512 KB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = sniffImageType(bytes);
  if (!contentType) return { error: "Use uma imagem PNG, JPG ou WEBP." };

  const supabase = await createSessionClient();
  // a política do banco só aceita foto de produto da própria empresa
  const { error } = await supabase.from("product_photos").upsert({
    product_id: productId,
    company_id: current.company.id,
    content_type: contentType,
    data_base64: Buffer.from(bytes).toString("base64"),
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: "Não foi possível salvar a foto. Tente novamente." };
  revalidatePath(`/app/produtos/${productId}`);
  return { success: "Foto salva." };
}

export async function removeProductPhotoAction(productId: string): Promise<ActionResult> {
  const current = await getCurrentCompany();
  if (!current || !isUuid(productId)) return { error: "Produto inválido." };
  const supabase = await createSessionClient();
  const { error } = await supabase.from("product_photos").delete().eq("product_id", productId).eq("company_id", current.company.id);
  if (error) return { error: "Não foi possível remover a foto." };
  revalidatePath(`/app/produtos/${productId}`);
  return { success: "Foto removida." };
}
