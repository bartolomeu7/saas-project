import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketingShell } from "@/components/marketing/shell";
import { BlogArticleView } from "@/components/marketing/blog-article";
import { relatedPosts } from "@/content/blog";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { getAdminBlogPost } from "@/lib/blog/admin-queries";
import { getAllPosts, postFromRow } from "@/lib/blog/queries";
import { getPublicPlans } from "@/lib/billing/queries";
import { trialLabelOf } from "@/lib/billing/pricing-display";

// Pré-visualização de um artigo (rascunho ou publicado) para o administrador: nunca indexada.
export const metadata: Metadata = { title: "Pré-visualização do artigo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function BlogPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const row = await getAdminBlogPost((await params).id);
  if (!row) notFound();
  const post = postFromRow({ ...row, publishedAt: (row.publishedAt ?? new Date().toISOString()).slice(0, 10), updatedAt: row.updatedAt.slice(0, 10) });
  const trialLabel = trialLabelOf(await getPublicPlans());
  return (
    <MarketingShell>
      <p className="bg-amber-500/15 px-4 py-2 text-center text-sm font-medium text-amber-200">
        Pré-visualização {row.status === "published" ? "(artigo publicado)" : "(rascunho: ainda não aparece no site)"}
      </p>
      <BlogArticleView post={post} related={relatedPosts(post, await getAllPosts())} trialLabel={trialLabel} />
    </MarketingShell>
  );
}
