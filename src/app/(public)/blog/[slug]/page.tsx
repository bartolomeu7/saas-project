import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicOpenGraph, siteConfig } from "@/config/site";
import { MarketingShell } from "@/components/marketing/shell";
import { BlogArticleView } from "@/components/marketing/blog-article";
import { JsonLd } from "@/components/seo/json-ld";
import { POSTS, blogPath, relatedPosts } from "@/content/blog";
import { getAllPosts } from "@/lib/blog/queries";
import { getPublicPlans } from "@/lib/billing/queries";
import { trialLabelOf } from "@/lib/billing/pricing-display";
import { buildArticleData } from "@/lib/seo/structured-data";

// Os artigos do código nascem prontos; os publicados pelo painel abrem sob demanda (endereço desconhecido = 404).
export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = (await getAllPosts()).find((item) => item.slug === slug);
  if (!post) return {};
  const path = blogPath(post.slug);
  return {
    title: post.metaTitle,
    description: post.description,
    alternates: { canonical: `${siteConfig.url}${path}` },
    openGraph: {
      ...publicOpenGraph(path, { title: post.title, description: post.description }),
      // ao compartilhar o link, aparece a imagem do próprio artigo
      ...(post.images?.[0] ? { images: [{ url: `${siteConfig.url}${post.images[0].src}`, width: 1200, height: 675, alt: post.images[0].alt }] } : {}),
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const all = await getAllPosts();
  const post = all.find((item) => item.slug === slug);
  if (!post) notFound();

  const path = blogPath(post.slug);
  const trialLabel = trialLabelOf(await getPublicPlans());
  const breadcrumb = [
    { name: "Início", path: "/" },
    { name: "Conteúdo", path: "/blog" },
    { name: post.title, path },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={buildArticleData({ origin: siteConfig.url, name: siteConfig.name, logoPath: "/logo.png", path, headline: post.title, description: post.description, date: post.updatedAt ?? post.publishedAt, image: post.images?.[0]?.src, breadcrumb })}
      />
      <BlogArticleView post={post} related={relatedPosts(post, all)} trialLabel={trialLabel} />
    </MarketingShell>
  );
}
