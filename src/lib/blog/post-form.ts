/** Conferência do formulário do artigo (painel do administrador): regras puras, sem banco. O banco repete os limites. */

import { BLOG_CATEGORIES } from "../../content/blog.ts";
import { BLOG_IMAGE_SLOTS } from "./markdown.ts";

/** Endereços que o site já usa em /blog/<algo>. */
export const RESERVED_SLUGS = ["img", "previa"];
export const MAX_IMAGE_BYTES = 1_000_000;

export interface PostFields {
  slug: string;
  category: string;
  title: string;
  metaTitle: string;
  summary: string;
  description: string;
  highlights: string[];
  bodyMd: string;
  status: "draft" | "published";
}

const range = (value: string, min: number, max: number, label: string) =>
  value.length < min || value.length > max ? `${label}: use de ${min} a ${max} letras (agora ${value.length}).` : null;

/** Primeiros bytes -> tipo da imagem (nunca confia no nome nem no tipo que o navegador informou). */
export function detectImageType(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const at = (i: number) => bytes[i] ?? -1;
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return "image/png";
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 && at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50) return "image/webp";
  return null;
}

export function parsePostFields(raw: Record<string, unknown>, options: { staticSlugs?: readonly string[] } = {}): { error: string } | { data: PostFields } {
  const text = (name: string) => (typeof raw[name] === "string" ? (raw[name] as string).replace(/\r\n/g, "\n").trim() : "");
  const slug = text("slug").toLowerCase();
  const status = text("status");
  const category = text("category");
  const data: PostFields = {
    slug,
    category,
    title: text("title"),
    metaTitle: text("metaTitle"),
    summary: text("summary"),
    description: text("description"),
    highlights: text("highlights").split("\n").map((line) => line.replace(/^[-*]\s*/, "").trim()).filter(Boolean),
    bodyMd: text("bodyMd"),
    status: status === "published" ? "published" : "draft",
  };

  const problem =
    (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 90 ? "Endereço (slug): só letras minúsculas, números e hífen (até 90)." : null) ??
    (RESERVED_SLUGS.includes(slug) || options.staticSlugs?.includes(slug) ? "Este endereço já é usado por outra página do blog." : null) ??
    (BLOG_CATEGORIES.some((c) => c.slug === category) ? null : "Escolha a categoria.") ??
    range(data.title, 10, 140, "Título") ??
    range(data.metaTitle, 5, 60, "Título da aba do navegador") ??
    range(data.summary, 20, 160, "Resumo do card") ??
    range(data.description, 80, 170, "Descrição para o Google") ??
    (data.highlights.length > 6 || data.highlights.some((h) => h.length > 200) ? "Resumo rápido: no máximo 6 itens de até 200 letras." : null) ??
    range(data.bodyMd, 200, 40000, "Texto") ??
    (status !== "draft" && status !== "published" ? "Situação inválida." : null);
  if (problem) return { error: problem };

  const marker = /!\[[^\]]*\]\(img:(\d+)\)/g;
  for (const m of data.bodyMd.matchAll(marker)) {
    if (Number(m[1]) < 1 || Number(m[1]) > BLOG_IMAGE_SLOTS) return { error: `Imagem no texto: use img:1, img:2 ou img:3 (achei img:${m[1]}).` };
  }
  return { data };
}
