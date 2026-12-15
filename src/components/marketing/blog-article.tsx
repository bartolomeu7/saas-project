import Link from "next/link";
import { BlogBody, BlogCard, BlogCover, BlogHighlights, BlogInlineCta, BlogToc, categoryName } from "@/components/marketing/blog";
import { FinalCta } from "@/components/marketing/sections";
import type { BlogPost } from "@/content/blog";
import { readingMinutes } from "@/lib/blog/markdown";

const date = (iso: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));

/** O artigo inteiro (cabeçalho, resumo, índice, texto, relacionados e convite final). Usado no site e na pré-visualização do painel. */
export function BlogArticleView({ post, related, trialLabel }: { post: BlogPost; related: BlogPost[]; trialLabel: string | null }) {
  const crumbs = [
    { name: "Início", path: "/" },
    { name: "Conteúdo", path: "/blog" },
  ];
  const minutes = readingMinutes(post.body);
  return (
    <>
      <article>
        <header className="site-section !pb-10">
          <div className="container max-w-4xl">
            <nav aria-label="Trilha" className="text-sm text-muted-foreground">
              <ol className="flex flex-wrap items-center gap-2">
                {crumbs.map((item) => (
                  <li key={item.path} className="flex items-center gap-2">
                    <Link href={item.path} className="site-link hover:text-foreground">{item.name}</Link>
                    <span aria-hidden="true">/</span>
                  </li>
                ))}
                <li aria-current="page">
                  <Link href={`/blog?categoria=${post.category}`} className="site-link hover:text-foreground">{categoryName(post.category)}</Link>
                </li>
              </ol>
            </nav>
            <h1 className="site-h1 mt-6">
              <span className="site-mask"><span>{post.title}</span></span>
            </h1>
            <p className="site-lead prime-enter mt-6">{post.summary}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              Publicado em <time dateTime={post.publishedAt}>{date(post.publishedAt)}</time>
              {post.updatedAt && <> · Atualizado em <time dateTime={post.updatedAt}>{date(post.updatedAt)}</time></>} · {minutes} min de leitura
            </p>
          </div>
        </header>

        <div className="container flex max-w-4xl flex-col gap-8 pb-16">
          <BlogCover post={post} priority sizes="(min-width: 896px) 896px, 100vw" />
          {post.highlights && <BlogHighlights items={post.highlights} />}
          <BlogToc blocks={post.body} />
          {post.highlights && <BlogInlineCta trialLabel={trialLabel} />}
          <BlogBody blocks={post.body} images={post.images} cta={<BlogInlineCta trialLabel={trialLabel} />} />
        </div>
      </article>

      {related.length > 0 && (
        <section className="site-section site-band" aria-labelledby="relacionados-titulo">
          <div className="container">
            <h2 id="relacionados-titulo" className="text-2xl font-semibold tracking-tight text-foreground">Continue lendo</h2>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <li key={item.slug} className="flex">
                  <div className="flex w-full [&>article]:w-full"><BlogCard post={item} /></div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <FinalCta trialLabel={trialLabel} />
    </>
  );
}
