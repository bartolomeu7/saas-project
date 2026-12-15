import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicOpenGraph, siteConfig } from "@/config/site";
import { MarketingShell } from "@/components/marketing/shell";
import { BlogBody, BlogCard, BlogCover, categoryName } from "@/components/marketing/blog";
import { FinalCta } from "@/components/marketing/sections";
import { JsonLd } from "@/components/seo/json-ld";
import { POSTS, blogPath, getPost } from "@/content/blog";
import { getPublicPlans } from "@/lib/billing/queries";
import { trialLabelOf } from "@/lib/billing/pricing-display";
import { buildArticleData } from "@/lib/seo/structured-data";

// Só os artigos da lista existem (endereço desconhecido = 404). O botão do teste lê o catálogo de planos a cada visita.
export const dynamicParams = false;

export function generateStaticParams() {
  return POSTS.map((post) => ({ slug: post.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  const path = blogPath(post.slug);
  return {
    title: post.metaTitle,
    description: post.description,
    alternates: { canonical: `${siteConfig.url}${path}` },
    openGraph: publicOpenGraph(path, { title: post.title, description: post.description }),
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const path = blogPath(post.slug);
  const trialLabel = trialLabelOf(await getPublicPlans());
  const related = post.related.flatMap((slug) => getPost(slug) ?? []);
  const breadcrumb = [
    { name: "Início", path: "/" },
    { name: "Conteúdo", path: "/blog" },
    { name: post.title, path },
  ];

  return (
    <MarketingShell>
      <JsonLd
        data={buildArticleData({ origin: siteConfig.url, name: siteConfig.name, logoPath: "/logo.png", path, headline: post.title, description: post.description, date: post.publishedAt, breadcrumb })}
      />

      <article>
        <header className="site-section !pb-10">
          <div className="container max-w-4xl">
            <nav aria-label="Trilha" className="text-sm text-muted-foreground">
              <ol className="flex flex-wrap items-center gap-2">
                {breadcrumb.slice(0, -1).map((item) => (
                  <li key={item.path} className="flex items-center gap-2">
                    <Link href={item.path} className="site-link hover:text-foreground">
                      {item.name}
                    </Link>
                    <span aria-hidden="true">/</span>
                  </li>
                ))}
                <li aria-current="page">
                  <Link href={`/blog?categoria=${post.category}`} className="site-link hover:text-foreground">
                    {categoryName(post.category)}
                  </Link>
                </li>
              </ol>
            </nav>
            <h1 className="site-h1 mt-6">
              <span className="site-mask">
                <span>{post.title}</span>
              </span>
            </h1>
            <p className="site-lead prime-enter mt-6">{post.summary}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              Publicado em <time dateTime={post.publishedAt}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(post.publishedAt))}</time>
            </p>
          </div>
        </header>

        <div className="container flex max-w-4xl flex-col gap-10 pb-16">
          <BlogCover post={post} priority sizes="(min-width: 896px) 896px, 100vw" />
          <BlogBody blocks={post.body} />
        </div>
      </article>

      {related.length > 0 && (
        <section className="site-section site-band" aria-labelledby="relacionados-titulo">
          <div className="container">
            <h2 id="relacionados-titulo" className="text-2xl font-semibold tracking-tight text-foreground">
              Continue lendo
            </h2>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <li key={item.slug} className="flex">
                  <div className="flex w-full [&>article]:w-full">
                    <BlogCard post={item} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <FinalCta trialLabel={trialLabel} />
    </MarketingShell>
  );
}
