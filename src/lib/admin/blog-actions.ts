"use server";

import { revalidatePath } from "next/cache";
import { POSTS } from "@/content/blog";
import { createSessionClient } from "@/lib/supabase/server";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { BLOG_IMAGE_SLOTS } from "@/lib/blog/markdown";
import { MAX_IMAGE_BYTES, detectImageType, parsePostFields } from "@/lib/blog/post-form";
import { getAdminBlogPost } from "@/lib/blog/admin-queries";
import { cleanText } from "@/lib/validations/common";

/**
 * Publicar artigos do blog — painel do administrador. Qualquer administrador ativo (requirePlatformAdmin + is_platform_admin()
 * dentro de cada função do banco). Aqui se confere o formato; o banco repete os limites e registra a auditoria.
 */

export interface BlogActionResult {
  error?: string;
  success?: string;
  id?: string;
}

const userMessage = (error: { message: string; code?: string }) =>
  error.message === "not authorized" ? "Você não tem permissão para realizar esta operação." : error.code === "P0001" ? error.message : "Não foi possível concluir a operação. Tente novamente.";

function refresh(slug?: string) {
  revalidatePath("/admin/blog");
  revalidatePath("/blog");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/blog/${slug}`);
}

export async function saveBlogPostAction(formData: FormData): Promise<BlogActionResult> {
  await requirePlatformAdmin();
  const raw: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) if (typeof value === "string") raw[key] = key === "bodyMd" ? value : cleanText(value);
  const parsed = parsePostFields(raw, { staticSlugs: POSTS.map((post) => post.slug) });
  if ("error" in parsed) return { error: parsed.error };

  const idValue = formData.get("id");
  const id = typeof idValue === "string" && idValue ? idValue : null;
  const existing = id ? await getAdminBlogPost(id) : null;
  if (id && !existing) return { error: "Artigo não encontrado." };

  // Confere as imagens antes de gravar qualquer coisa.
  const uploads: { position: number; type: string; base64: string; alt: string; caption: string }[] = [];
  const textOnly: { position: number; alt: string; caption: string }[] = [];
  const removals: number[] = [];
  for (let position = 1; position <= BLOG_IMAGE_SLOTS; position++) {
    const file = formData.get(`image${position}`);
    const alt = String(formData.get(`alt${position}`) ?? "").trim();
    const caption = String(formData.get(`caption${position}`) ?? "").trim().slice(0, 200);
    const current = existing?.images.find((image) => image.position === position);
    if (formData.get(`remove${position}`) === "on" && current) {
      removals.push(position);
      continue;
    }
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_IMAGE_BYTES) return { error: `Imagem ${position}: tamanho máximo 1 MB.` };
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = detectImageType(bytes);
      if (!type) return { error: `Imagem ${position}: use PNG, JPG ou WEBP.` };
      if (alt.length < 5 || alt.length > 200) return { error: `Imagem ${position}: descreva a imagem no texto alternativo (5 a 200 letras).` };
      uploads.push({ position, type, base64: Buffer.from(bytes).toString("base64"), alt, caption });
    } else if (current && (alt !== current.alt || caption !== (current.caption ?? ""))) {
      if (alt.length < 5 || alt.length > 200) return { error: `Imagem ${position}: texto alternativo de 5 a 200 letras.` };
      textOnly.push({ position, alt, caption });
    }
  }
  const usesImage = [...parsed.data.bodyMd.matchAll(/!\[[^\]]*\]\(img:(\d)\)/g)].map((m) => Number(m[1]));
  const willHave = (position: number) => uploads.some((u) => u.position === position) || (existing?.images.some((i) => i.position === position) && !removals.includes(position));
  const missing = usesImage.find((position) => !willHave(position));
  if (missing) return { error: `O texto usa a imagem ${missing}, mas ela não foi enviada.` };
  if (parsed.data.status === "published" && !willHave(1)) return { error: "Para publicar, envie pelo menos a imagem de destaque (imagem 1)." };

  const supabase = (await createSessionClient()) as any;
  const { data: savedId, error } = await supabase.rpc("admin_save_blog_post", {
    p_id: id,
    p_slug: parsed.data.slug,
    p_category: parsed.data.category,
    p_title: parsed.data.title,
    p_meta_title: parsed.data.metaTitle,
    p_summary: parsed.data.summary,
    p_description: parsed.data.description,
    p_highlights: parsed.data.highlights,
    p_body_md: parsed.data.bodyMd,
    p_status: parsed.data.status,
  });
  if (error) return { error: userMessage(error) };

  for (const position of removals) {
    const { error: e } = await supabase.rpc("admin_delete_blog_image", { p_post_id: savedId, p_position: position });
    if (e) return { error: userMessage(e), id: savedId };
  }
  for (const u of uploads) {
    const { error: e } = await supabase.rpc("admin_save_blog_image", { p_post_id: savedId, p_position: u.position, p_content_type: u.type, p_data_base64: u.base64, p_alt: u.alt, p_caption: u.caption });
    if (e) return { error: `Artigo salvo, mas a imagem ${u.position} falhou: ${userMessage(e)}`, id: savedId };
  }
  for (const t of textOnly) {
    const { error: e } = await supabase.rpc("admin_update_blog_image_text", { p_post_id: savedId, p_position: t.position, p_alt: t.alt, p_caption: t.caption });
    if (e) return { error: userMessage(e), id: savedId };
  }

  refresh(parsed.data.slug);
  if (existing && existing.slug !== parsed.data.slug) revalidatePath(`/blog/${existing.slug}`);
  return { success: parsed.data.status === "published" ? "Artigo publicado." : "Rascunho salvo.", id: savedId };
}
