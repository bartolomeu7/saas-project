/** Peças do blog (cards, capa e texto do artigo). Componentes de servidor; o conteúdo vem de src/content/blog.ts. */
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Boxes, CalendarDays, FileSignature, LineChart, Wallet, type LucideIcon } from "lucide-react";
import { BLOG_CATEGORIES, blogPath, splitLinks, type BlogBlock, type BlogPost } from "@/content/blog";
import { cn } from "@/lib/utils";

const CATEGORY_ICON: Record<string, LucideIcon> = { estoque: Boxes, caixa: Wallet, orcamentos: FileSignature, agenda: CalendarDays, gestao: LineChart };
export const categoryName = (slug: string) => BLOG_CATEGORIES.find((category) => category.slug === slug)?.name ?? "";

/** Foto do artigo, ou (enquanto não há foto) uma capa com o ícone da categoria. O texto alternativo é sempre o do artigo. */
export function BlogCover({ post, priority = false, sizes = "(min-width: 1024px) 33vw, 100vw", className }: { post: BlogPost; priority?: boolean; sizes?: string; className?: string }) {
  if (post.image) {
    return (
      <div className={cn("overflow-hidden rounded-xl border border-border", className)}>
        <Image src={post.image.src} alt={post.coverAlt} width={post.image.width} height={post.image.height} sizes={sizes} priority={priority} className="aspect-[16/9] h-full w-full object-cover" />
      </div>
    );
  }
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

function Rich({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, index) =>
        "href" in part ? (
          <Link key={index} href={part.href} className="font-medium text-foreground underline underline-offset-4 hover:text-[hsl(var(--site-accent))]">
            {part.text}
          </Link>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

export function BlogBody({ blocks }: { blocks: BlogBlock[] }) {
  return (
    <div className="flex flex-col">
      {blocks.map((block, index) => {
        if ("h2" in block) return <h2 key={index} className="mt-10 text-2xl font-semibold tracking-tight text-foreground first:mt-0">{block.h2}</h2>;
        if ("p" in block) return <p key={index} className="mt-4 text-lg leading-8 text-muted-foreground"><Rich text={block.p} /></p>;
        return (
          <ul key={index} className="mt-4 list-disc space-y-2 pl-6 text-lg leading-8 text-muted-foreground marker:text-[hsl(var(--site-accent))]">
            {block.ul.map((item) => (
              <li key={item}><Rich text={item} /></li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
