import "server-only";

import { createSessionClient } from "@/lib/supabase/server";

export interface AdminBlogRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: "draft" | "published";
  publishedAt: string | null;
  updatedAt: string;
}

export interface AdminBlogPost extends Omit<AdminBlogRow, "title"> {
  title: string;
  metaTitle: string;
  summary: string;
  description: string;
  highlights: string[];
  bodyMd: string;
  images: { id: string; position: number; alt: string; caption: string | null }[];
}

/** Só administrador: a função do banco confere (is_platform_admin) e a página já barrou antes. */
export async function listAdminBlogPosts(): Promise<AdminBlogRow[]> {
  const supabase = (await createSessionClient()) as any;
  const { data, error } = await supabase.rpc("admin_list_blog_posts");
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminBlogRow[];
}

export async function getAdminBlogPost(id: string): Promise<AdminBlogPost | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const supabase = (await createSessionClient()) as any;
  const { data, error } = await supabase.rpc("admin_get_blog_post", { p_id: id });
  if (error) throw new Error(error.message);
  return (data as AdminBlogPost | null) ?? null;
}
