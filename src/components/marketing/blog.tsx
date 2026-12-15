/** Peças do blog (cards, capa e texto do artigo). Componentes de servidor; o conteúdo vem de src/content/blog.ts. */
import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Boxes, CalendarDays, FileSignature, LineChart, Wallet, type LucideIcon } from "lucide-react";
import { BLOG_CATEGORIES, blogPath, splitLinks, type BlogBlock, type BlogImage, type BlogPost } from "@/content/blog";
import { CopyButton } from "@/components/marketing/copy-button";
import { PrimaryCta } from "@/components/marketing/sections";
import { cn } from "@/lib/utils";

const CATEGORY_ICON: Record<string, LucideIcon> = { estoque: Boxes, caixa: Wallet, orcamentos: FileSignature, agenda: CalendarDays, gestao: LineChart };
export const categoryName = (slug: string) => BLOG_CATEGORIES.find((category) => category.slug === slug)?.name ?? "";

/** Imagem do artigo (as de /blog/img são do painel e não passam pelo otimizador). */
export function BlogImageView({ image, priority = false, sizes, className }: { image: BlogImage; priority?: boolean; sizes?: string; className?: string }) {
  return (
    <Image
      src={image.src}
      alt={image.alt}
      width={1200}
      height={675}
      sizes={sizes}
      priority={priority}
      unoptimized={image.src.startsWith("/blog/img/")}
      className={cn("aspect-[16/9] h-full w-full rounded-xl border border-border object-cover", className)}
    />
  );
}

/** Imagem de destaque, ou (sem imagem) uma capa com o ícone da categoria. O texto alternativo é sempre o do artigo. */
export function BlogCover({ post, priority = false, sizes = "(min-width: 1024px) 33vw, 100vw", className }: { post: BlogPost; priority?: boolean; sizes?: string; className?: string }) {
  const first = post.images?.[0];
  if (first) return <BlogImageView image={first} priority={priority} sizes={sizes} className={className} />;
  const Icon = CATEGORY_ICON[post.category] ?? LineChart;
  return (
    <div
      role="img"
      aria-label={post.coverAlt}
      className={cn("flex aspect-[16/9] items-center justify-center overflow-hidden rounded-xl border border-border bg-gradient-to-br from-primary/25 via-card to-secondary", className)}
    >
      <Icon className="h-14 w-14 text-[hsl(var(--site-accent))]" strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}

export function BlogCard({ post }: { post: BlogPost }) {
  return (
    <article className="group relative flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 transition-shadow hover:shadow-card">
      <BlogCover post={post} />
      <div className="flex flex-1 flex-col gap-2 px-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-[hsl(var(--site-accent))]">{categoryName(post.category)}</p>
        <h3 className="text-lg font-semibold leading-snug text-foreground">{post.title}</h3>
        <p className="text-sm leading-6 text-muted-foreground">{post.summary}</p>
      </div>
      <Link
        href={blogPath(post.slug)}
        aria-label={`Ler: ${post.title}`}
        className="site-link inline-flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-foreground after:absolute after:inset-0 after:content-['']"
      >
        Ler
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </article>
  );
}

const BOLD = /\*\*(.+?)\*\*/g;

function Rich({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, index) => {
        if ("href" in part) {
          return (
            <Link key={index} href={part.href} className="font-medium text-foreground underline underline-offset-4 hover:text-[hsl(var(--site-accent))]">
              {part.text}
            </Link>
          );
        }
        return part.text.split(BOLD).map((piece, n) => (n % 2 ? <strong key={`${index}-${n}`} className="font-semibold text-foreground">{piece}</strong> : piece));
      })}
    </>
  );
}

const copyText = (lines: string[]) => lines.join("\n");

export function BlogBody({ blocks, images = [], cta }: { blocks: BlogBlock[]; images?: BlogImage[]; cta?: ReactNode }) {
  // o convite do meio aparece antes da quarta seção (artigos curtos não chegam lá e ficam só com o do início e o do fim)
  const h2Indexes = blocks.flatMap((block, index) => ("h2" in block ? [index] : []));
  const ctaIndex = cta && h2Indexes.length > 3 ? h2Indexes[3] : -1;
  return (
    <div className="flex flex-col">
      {blocks.map((block, index) => {
        if ("h2" in block) {
          return (
            <Fragment key={index}>
              {index === ctaIndex && <div className="mt-12">{cta}</div>}
              <h2 id={block.id} className="mt-12 scroll-mt-24 text-2xl font-semibold tracking-tight text-foreground first:mt-0">{block.h2}</h2>
            </Fragment>
          );
        }
        if ("h3" in block) return <h3 key={index} className="mt-8 text-xl font-semibold text-foreground">{block.h3}</h3>;
        if ("p" in block) return <p key={index} className="mt-4 text-lg leading-8 text-muted-foreground"><Rich text={block.p} /></p>;
        if ("ul" in block) {
          return (
            <ul key={index} className="mt-4 list-disc space-y-2 pl-6 text-lg leading-8 text-muted-foreground marker:text-[hsl(var(--site-accent))]">
              {block.ul.map((item) => <li key={item}><Rich text={item} /></li>)}
            </ul>
          );
        }
        if ("ol" in block) {
          return (
            <ol key={index} className="mt-4 list-decimal space-y-2 pl-6 text-lg leading-8 text-muted-foreground marker:font-semibold marker:text-[hsl(var(--site-accent))]">
              {block.ol.map((item) => <li key={item}><Rich text={item} /></li>)}
            </ol>
          );
        }
        if ("quote" in block) {
          return (
            <figure key={index} className="mt-4 rounded-xl border border-border border-l-4 border-l-[hsl(var(--site-accent))] bg-card p-4">
              <blockquote className="space-y-1 text-base leading-7 text-foreground">
                {block.quote.map((line, n) => <p key={n}>{line}</p>)}
              </blockquote>
              <figcaption className="mt-3 flex justify-end"><CopyButton text={copyText(block.quote)} /></figcaption>
            </figure>
          );
        }
        if ("table" in block) {
          return (
            <div key={index} className="mt-6 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[320px] border-collapse text-left text-base">
                <thead className="bg-card text-foreground">
                  <tr>{block.table.head.map((cell, n) => <th key={n} scope="col" className="px-4 py-3 font-semibold">{cell}</th>)}</tr>
                </thead>
                <tbody className="text-muted-foreground">
                  {block.table.rows.map((row, r) => (
                    <tr key={r} className="border-t border-border">{row.map((cell, n) => <td key={n} className="px-4 py-3">{cell}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const image = images[block.img - 1];
        if (!image) return null;
        return (
          <figure key={index} className="mt-8">
            <BlogImageView image={image} sizes="(min-width: 896px) 896px, 100vw" />
            {image.caption && <figcaption className="mt-2 text-center text-sm text-muted-foreground">{image.caption}</figcaption>}
          </figure>
        );
      })}
    </div>
  );
}

/** "Neste artigo": os subtítulos como links para a seção. */
export function BlogToc({ blocks }: { blocks: BlogBlock[] }) {
  const items = blocks.flatMap((block) => ("h2" in block && block.id ? [{ id: block.id, title: block.h2 }] : []));
  if (items.length < 3) return null;
  return (
    <nav aria-label="Neste artigo" className="rounded-xl border border-border bg-card p-5">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Neste artigo</p>
      <ol className="mt-3 grid gap-x-8 gap-y-2 text-base sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}><a href={`#${item.id}`} className="site-link text-foreground">{item.title}</a></li>
        ))}
      </ol>
    </nav>
  );
}

/** "Resumo rápido" no topo do artigo. */
export function BlogHighlights({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="resumo-rapido" className="rounded-xl border border-primary/40 bg-primary/5 p-5">
      <h2 id="resumo-rapido" className="text-lg font-semibold text-foreground">Resumo rápido</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-7 text-muted-foreground marker:text-[hsl(var(--site-accent))]">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}

/** Convite do teste grátis dentro do texto. */
export function BlogInlineCta({ trialLabel }: { trialLabel: string | null }) {
  return (
    <aside className="flex flex-col items-start gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-base font-medium text-foreground">Quer deixar a agenda e o caixa organizados em um só lugar?</p>
      <PrimaryCta trialLabel={trialLabel} className="shrink-0" />
    </aside>
  );
}
