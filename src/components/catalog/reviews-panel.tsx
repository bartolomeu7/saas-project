import { Star } from "lucide-react";
import { ReviewModeration } from "@/components/catalog/review-moderation";
import type { CatalogReview } from "@/lib/catalog/queries";
import { REVIEW_STATUS, starsText, type ReviewStatus } from "@/lib/catalog/reviews";
import { cn } from "@/lib/utils";

const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

// o nome da situação vai escrito: a cor sozinha não basta
const TAG: Record<ReviewStatus, string> = {
  pending: "bg-amber-500 text-black",
  approved: "bg-green-700 text-white",
  hidden: "bg-muted text-muted-foreground",
};

/** Avaliações dos clientes (aba de Pedidos online). Quem não é dono nem administrador só lê. */
export function ReviewsPanel({ reviews, canModerate }: { reviews: CatalogReview[]; canModerate: boolean }) {
  if (reviews.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        Nenhuma avaliação ainda. Quando você conclui um pedido, o botão &quot;Avisar cliente&quot; já leva o link para o cliente avaliar.
      </p>
    );
  }
  return (
    <>
      <p className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
        Toda avaliação nasce &quot;aguardando aprovação&quot;. {canModerate ? "Você aprova, oculta e responde; a nota e o texto do cliente não mudam." : "Só o proprietário ou um administrador aprova, oculta e responde."}
      </p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {reviews.map((review) => (
          <li key={review.id} className="grid content-start gap-2 rounded-lg border p-4 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex" role="img" aria-label={starsText(review.stars)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} aria-hidden="true" className={cn("h-4 w-4", n <= review.stars ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
                  ))}
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase", TAG[review.status])}>{REVIEW_STATUS[review.status]}</span>
              </div>
              <span className="text-xs text-muted-foreground">{when.format(new Date(review.created_at))}{review.catalog_orders ? ` · Pedido #${review.catalog_orders.number}` : ""}</span>
            </div>
            <p className="text-sm font-medium">{review.author}</p>
            {review.comment ? <p className="whitespace-pre-line text-sm">{review.comment}</p> : <p className="text-sm text-muted-foreground">Só a nota, sem comentário.</p>}
            {!canModerate && review.reply ? (
              <p className="rounded-md bg-muted/40 p-2 text-sm"><span className="font-medium">Resposta da loja:</span> {review.reply}</p>
            ) : null}
            {canModerate ? <ReviewModeration key={`${review.status}|${review.reply ?? ""}`} id={review.id} status={review.status} reply={review.reply} /> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
