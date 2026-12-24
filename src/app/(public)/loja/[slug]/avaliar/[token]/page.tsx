import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { ReviewForm } from "@/components/catalog/review-form";
import { serverNowMs } from "@/lib/booking/public";
import { isUuid } from "@/lib/booking/validate";
import { isCatalogSlug } from "@/lib/catalog/order";
import { getReviewInfo } from "@/lib/catalog/public";
import { starsText } from "@/lib/catalog/reviews";

// O código do link é secreto: nada fica em cache, nada vai para buscador e o endereço não segue para outros sites.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Avaliar pedido", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Params = Promise<{ slug: string; token: string }>;

export default async function ReviewPage({ params }: { params: Params }) {
  const { slug, token } = await params;
  // Endereço, código ou loja que não existem: a mesma resposta.
  const info = isCatalogSlug(slug) && isUuid(token) ? await getReviewInfo(slug, token) : null;
  if (!info) notFound();

  return (
    <main className="mx-auto grid max-w-md gap-5 px-4 py-10">
      <header className="grid gap-1 text-center">
        <p className="text-sm text-muted-foreground">Avaliação do pedido #{info.number}</p>
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{info.company}</h1>
      </header>

      {info.state === "open" ? (
        <ReviewForm slug={slug} token={token} company={info.company} openedAt={serverNowMs()} />
      ) : info.state === "done" ? (
        <div role="status" className="grid justify-items-center gap-2 rounded-lg border p-4 text-center">
          <div className="flex gap-1" aria-label={`Sua nota: ${starsText(info.stars ?? 0)}`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} aria-hidden="true" className={`h-7 w-7 ${n <= (info.stars ?? 0) ? "fill-amber-400 text-amber-500" : "text-muted-foreground"}`} />
            ))}
          </div>
          <p className="font-semibold">Este pedido já foi avaliado. Obrigado!</p>
          <p className="text-sm text-muted-foreground">A avaliação aparece na loja depois que a loja aprovar.</p>
        </div>
      ) : (
        <p role="status" className="rounded-lg border bg-muted/30 p-4 text-center text-sm">
          Este pedido ainda não foi concluído. Volte aqui quando {info.company} avisar que ele chegou.
        </p>
      )}
    </main>
  );
}
