import type { Metadata } from "next";
import Link from "next/link";
import { publicOpenGraph, siteConfig } from "@/config/site";
import { MarketingShell } from "@/components/marketing/shell";
import { BlogCard } from "@/components/marketing/blog";
import { FinalCta, PrimaryCta } from "@/components/marketing/sections";
import { BLOG_CATEGORIES, getCategory } from "@/content/blog";
import { getAllPosts } from "@/lib/blog/queries";
import { getPublicPlans } from "@/lib/billing/queries";
import { trialLabelOf } from "@/lib/billing/pricing-display";
import { cn } from "@/lib/utils";

const TITLE = "Conteúdo para organizar o seu negócio";
const DESCRIPTION = "Artigos práticos sobre estoque, caixa, orçamentos, agenda e gestão para pequenos negócios e MEI.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // o filtro por categoria (?categoria=) não vira outra página para o Google
  alternates: { canonical: `${siteConfig.url}/blog` },
  openGraph: publicOpenGraph("/blog"),
};

type Props = { searchParams: Promise<{ categoria?: string }> };

export default async function BlogPage({ searchParams }: Props) {
  const category = getCategory((await searchParams).categoria);
  const trialLabel = trialLabelOf(await getPublicPlans());
  const posts = (await getAllPosts()).filter((post) => !category || post.category === category.slug);
  const chip = (active: boolean) => cn("site-chip", active && "border-primary text-foreground");

  return (
    <MarketingShell>
      <section className="site-section" aria-labelledby="pagina-titulo">
        <div className="container">
          <h1 id="pagina-titulo" className="site-h1 max-w-4xl">
            <span className="site-mask">
              <span>{TITLE}.</span>
            </span>
          </h1>
          <p className="site-lead prime-enter mt-6 max-w-2xl">
            Textos curtos e práticos para quem atende o cliente e cuida das contas. Sem enrolação: o que fazer, em que ordem e como o Prime Ges ajuda.
          </p>
          <div className="prime-enter mt-8 flex flex-wrap items-center gap-4">
            <PrimaryCta trialLabel={trialLabel} />
            <Link href="/recursos" className="site-link text-sm font-medium text-foreground">
              Ver o que o sistema faz
            </Link>
          </div>

          <nav aria-label="Categorias" className="mt-14">
            <ul className="flex flex-wrap gap-2">
              <li>
                <Link href="/blog" aria-current={category ? undefined : "page"} className={chip(!category)}>
                  Todos
                </Link>
              </li>
              {BLOG_CATEGORIES.map((item) => (
                <li key={item.slug}>
                  <Link href={`/blog?categoria=${item.slug}`} aria-current={category?.slug === item.slug ? "page" : undefined} className={chip(category?.slug === item.slug)}>
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {posts.length > 0 ? (
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <li key={post.slug} className="flex">
                  <div className="flex w-full [&>article]:w-full">
                    <BlogCard post={post} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-8 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">Ainda não há artigos nesta categoria. Volte em breve.</p>
          )}
        </div>
      </section>

      <FinalCta trialLabel={trialLabel} />
    </MarketingShell>
  );
}
