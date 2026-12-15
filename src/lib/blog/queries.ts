import "server-only";

import { BLOG_CATEGORIES, POSTS, type BlogPost } from "@/content/blog";
import { parseMarkdown } from "@/lib/blog/markdown";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Artigos do blog = os do código (src/content/blog.ts) + os publicados pelo painel do administrador (banco).
 * Se o banco não responder, o blog continua de pé só com os do código.
 */

interface Row {
  slug: string;
  category: string;
  title: string;
  metaTitle: string;
  summary: string;
  description: string;
  highlights: string[];
  bodyMd: string;
  publishedAt: string;
  updatedAt: string;
  images: { id: string; alt: string; caption: string | null }[];
}

const TTL_MS = 60_000;
let cache: { posts: BlogPost[]; expiresAt: number } | null = null;

/** Linha do banco -> artigo. Categoria desconhecida vira "gestao" (o banco já confere, isto é só cinto). */
export function postFromRow(row: Row): BlogPost {
  const images = row.images.map((image) => ({ src: `/blog/img/${image.id}`, alt: image.alt, ...(image.caption ? { caption: image.caption } : {}) }));
  return {
    slug: row.slug,
    category: BLOG_CATEGORIES.some((c) => c.slug === row.category) ? row.category : "gestao",
    title: row.title,
    metaTitle: row.metaTitle,
    summary: row.summary,
    description: row.description,
    publishedAt: row.publishedAt,
    ...(row.updatedAt !== row.publishedAt ? { updatedAt: row.updatedAt } : {}),
    coverAlt: images[0]?.alt ?? row.title,
    ...(images.length ? { images } : {}),
    ...(row.highlights.length ? { highlights: row.highlights } : {}),
    body: parseMarkdown(row.bodyMd),
    related: [],
  };
}

async function publishedFromDb(): Promise<BlogPost[]> {
  if (cache && Date.now() < cache.expiresAt) return cache.posts;
  try {
    const { data, error } = await createPublicClient().rpc("get_public_blog_posts").abortSignal(AbortSignal.timeout(4_000));
    if (error) throw new Error(error.message);
    const posts = ((data ?? []) as unknown as Row[]).map(postFromRow);
    cache = { posts, expiresAt: Date.now() + TTL_MS };
    return posts;
  } catch (error) {
    console.error("[blog] artigos do banco indisponíveis:", error instanceof Error ? error.message : "erro desconhecido");
    return [];
  }
}

/** Todos os publicados, os mais recentes primeiro. Um endereço do código nunca é substituído por um do banco. */
export async function getAllPosts(): Promise<BlogPost[]> {
  const fromDb = (await publishedFromDb()).filter((post) => !POSTS.some((own) => own.slug === post.slug));
  return [...POSTS, ...fromDb].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function getPublishedPost(slug: string): Promise<BlogPost | undefined> {
  return (await getAllPosts()).find((post) => post.slug === slug);
}
