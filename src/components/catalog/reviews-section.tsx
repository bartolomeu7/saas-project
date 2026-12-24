import { BadgeCheck, Star } from "lucide-react";
import { barPercent, formatAverage, reviewDay, reviewsCount, starsText, type ShopReviews } from "@/lib/catalog/reviews";
import { cn } from "@/lib/utils";

/** Estrelas só de enfeite: o texto vai em aria-label, para o leitor de tela falar "4 de 5 estrelas" uma vez só. */
function Stars({ value, className }: { value: number; className: string }) {
  return (
    <span className="flex" role="img" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden="true" className={cn(className, n <= value ? "fill-amber-400 text-amber-500" : "text-muted-foreground/60")} />
      ))}
    </span>
  );
}

/** Nota no cartão do topo da loja; clicar leva à seção de avaliações. */
export function RatingPill({ reviews }: { reviews: ShopReviews }) {
  return (
    <a
      href="#avaliacoes"
      aria-label={`Nota ${formatAverage(reviews.avg)} de 5, ${reviewsCount(reviews.count)}. Ver avaliações`}
      className="flex w-fit items-center gap-1 rounded-full text-sm font-medium underline-offset-4 hover:underline"
    >
      <Star aria-hidden="true" className="h-4 w-4 fill-amber-400 text-amber-500" />
      {formatAverage(reviews.avg)}
      <span className="font-normal text-muted-foreground">({reviews.count})</span>
    </a>
  );
}

/** "Avaliações dos clientes": só as aprovadas pela loja (o banco já filtra). */
export function ReviewsSection({ reviews }: { reviews: ShopReviews }) {
  const { avg, count, distribution, list } = reviews;
  return (
    <section id="avaliacoes" aria-labelledby="avaliacoes-titulo" className="grid scroll-mt-20 gap-4 rounded-2xl border bg-card p-4 sm:p-5">
      <h2 id="avaliacoes-titulo" className="text-xl font-semibold tracking-tight">Avaliações dos clientes</h2>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-10">
        <div className="grid justify-items-start gap-1">
          <p className="text-5xl font-bold leading-none">
            {formatAverage(avg)}
            <span className="text-base font-normal text-muted-foreground"> de 5</span>
          </p>
          <Stars value={Math.round(avg)} className="h-5 w-5" />
          <p className="text-sm text-muted-foreground">{reviewsCount(count)}</p>
        </div>
        <ul aria-label="Quantidade de avaliações por nota" className="grid gap-1.5">
          {([5, 4, 3, 2, 1] as const).map((stars) => {
            const total = distribution[stars - 1] ?? 0;
            return (
              <li key={stars} className="flex items-center gap-2 text-sm">
                <span className="w-[4.5rem] shrink-0">{starsText(stars)}</span>
                <span aria-hidden="true" className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${barPercent(total, count)}%` }} />
                </span>
                <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">{total}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="text-xs text-muted-foreground">Avaliações de clientes com pedido concluído. A loja confere antes de publicar.</p>

      <ul className="grid gap-3 lg:grid-cols-2">
        {list.map((review, index) => (
          <li key={index} className="grid content-start gap-2 rounded-xl border bg-background/40 p-3 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <Stars value={review.stars} className="h-4 w-4" />
                <p className="text-sm font-semibold">{review.name}</p>
              </div>
              <time dateTime={review.date} className="text-xs text-muted-foreground">{reviewDay(review.date)}</time>
            </div>
            <p className="flex w-fit items-center gap-1 text-xs text-muted-foreground">
              <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5 text-emerald-500" />
              Pedido verificado
            </p>
            {review.comment ? <p className="whitespace-pre-line text-sm">{review.comment}</p> : null}
            {review.reply ? (
              <div className="grid gap-0.5 rounded-lg bg-muted/40 p-2 text-sm">
                <p className="text-xs font-medium text-muted-foreground">Resposta da loja</p>
                <p className="whitespace-pre-line">{review.reply}</p>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {count > list.length ? <p className="text-center text-xs text-muted-foreground">Mostrando as {list.length} mais recentes de {count}.</p> : null}
    </section>
  );
}
