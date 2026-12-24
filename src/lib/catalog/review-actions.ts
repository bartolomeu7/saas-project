"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { connectionHash } from "@/lib/booking/public";
import { isUuid, MAX_FILL_MS, MIN_FILL_MS } from "@/lib/booking/validate";
import { isCatalogSlug } from "@/lib/catalog/order";
import { REVIEW_COMMENT_MAX, reviewError } from "@/lib/catalog/reviews";
import { cleanText } from "@/lib/validations/common";

export interface ReviewState {
  error?: string;
  done?: boolean;
}

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

/** Avaliação do cliente final, sem login: o código do link já diz de qual pedido é. Nasce "aguardando aprovação". */
export async function submitReviewAction(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  // Campo-isca: o visitante não o vê; quem preenche é robô.
  if (text(formData.get("website"))) return { error: reviewError("error") };

  const slug = text(formData.get("slug"));
  const token = text(formData.get("token"));
  const elapsed = Date.now() - Number(text(formData.get("openedAt")));
  if (!Number.isFinite(elapsed) || elapsed > MAX_FILL_MS) return { error: "A página ficou aberta por muito tempo. Atualize e envie de novo." };
  if (elapsed < MIN_FILL_MS) return { error: "Aguarde um instante e envie de novo." };
  if (!isCatalogSlug(slug) || !isUuid(token)) return { error: reviewError("not_found") };

  const stars = Number(text(formData.get("stars")));
  const comment = cleanText(text(formData.get("comment")));
  if (!Number.isInteger(stars) || stars < 1 || stars > 5 || comment.length > REVIEW_COMMENT_MAX) return { error: reviewError("invalid") };
  if (text(formData.get("consent")) !== "on") return { error: reviewError("consent") };

  const { data, error } = await createAdminClient().rpc("public_catalog_review_submit", {
    p_slug: slug,
    p_token: token,
    p_stars: stars,
    p_comment: comment || null,
    p_consent: true,
    p_ip_hash: await connectionHash(),
  });
  const result = data as unknown as { ok?: boolean; code?: string } | null;
  if (error || !result) {
    console.error("[catalogo] falha ao gravar a avaliação:", error?.message ?? "sem resposta");
    return { error: reviewError("error") };
  }
  return result.ok ? { done: true } : { error: reviewError(result.code) };
}
