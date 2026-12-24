import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { CatalogStore } from "@/components/catalog/catalog-store";
import { RatingPill, ReviewsSection } from "@/components/catalog/reviews-section";
import { serverNowMs } from "@/lib/booking/public";
import { nicheFromBusinessType } from "@/config/niches";
import { acceptedPayments, catalogBackground, isCatalogSlug, money } from "@/lib/catalog/order";
import { etaText, formatAddress, storeStatus, weekRows } from "@/lib/catalog/hours";
import { getCatalogInfo, type CatalogInfo } from "@/lib/catalog/public";
import { catalogStyle, coverBackground, styledLayout, styleVars, swatchBackground } from "@/lib/catalog/styles";

// Preços e produtos de agora; nada fica guardado em cache.
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** A página de uma empresa não deve aparecer em buscadores: quem divulga o link é a própria empresa. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const info = isCatalogSlug(slug) ? await getCatalogInfo(slug) : null;
  return { title: info ? `Pedidos — ${info.company.name}` : "Catálogo indisponível", robots: { index: false, follow: false } };
}

/** Só o que o cadastro já diz: entrega, tempo estimado, pedido mínimo e formas de pagamento. Sem taxa de entrega, sem bloco de entrega. */
function facts(info: CatalogInfo) {
  const { delivery } = info;
  const fees = delivery.neighborhoods.map((row) => Number(row.fee));
  const rows: [string, string][] = [];
  if (delivery.type === "fixed") rows.push(["Entrega", Number(delivery.value) > 0 ? money(Number(delivery.value)) : "Grátis"]);
  if (delivery.type === "by_neighborhood" && fees.length) {
    const [low, high] = [Math.min(...fees), Math.max(...fees)];
    rows.push(["Entrega", low === high ? money(low) : `${money(low)} – ${money(high)}`]);
  }
  const eta = etaText(info.eta);
  if (eta) rows.push(["Tempo estimado", eta]);
  if (Number(info.min_order) > 0) rows.push(["Pedido mínimo", money(Number(info.min_order))]);
  rows.push(["Pagamento", acceptedPayments(info.payments).map((method) => method.label).join(" · ")]);
  return rows;
}

export default async function PublicCatalogPage({ params }: { params: Params }) {
  const { slug } = await params;
  // Endereço mal formado, inexistente, desligado ou de empresa sem assinatura: a mesma resposta.
  const info = isCatalogSlug(slug) ? await getCatalogInfo(slug) : null;
  if (!info) notFound();

  const niche = info.company.niche ?? nicheFromBusinessType(info.company.business_type);
  const style = catalogStyle(info.style, niche);
  const layout = styledLayout(niche, style);
  const background = catalogBackground(info.background);
  const status = storeStatus(info.hours_state, info.accept_when_closed);
  const logo = (size: string) =>
    info.company.logo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/loja/${slug}/logo?v=${info.company.logo}`} alt="" className={`${size} shrink-0 rounded-xl bg-white object-contain p-1`} />
    ) : (
      <span aria-hidden="true" className={`${size} flex shrink-0 items-center justify-center rounded-xl`} style={{ background: swatchBackground(style) }}>
        {style.emoji}
      </span>
    );

  return (
    <div className={`${background.light ? "light" : ""} catalog-themed min-h-screen bg-background text-foreground`} style={{ "--background": background.hsl, ...styleVars(style) } as CSSProperties}>
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
          {logo("h-9 w-9 text-lg")}
          <p className="min-w-0 truncate font-semibold">{info.company.name}</p>
        </div>
      </header>
      <div aria-hidden="true" className="h-40 overflow-hidden border-b sm:h-48" style={{ background: coverBackground(style) }}>
        <div className="relative mx-auto h-full max-w-5xl px-4">
          <span className="absolute bottom-16 right-4 select-none text-6xl sm:bottom-20 sm:text-7xl">{style.emoji}</span>
        </div>
      </div>
      <main className="mx-auto grid max-w-5xl gap-6 px-4 pb-10">
        <section aria-label="Sobre a loja" className="relative -mt-12 grid gap-4 rounded-2xl border bg-card p-4 shadow-lg sm:p-5">
          <div className="flex items-center gap-4">
            {logo("h-16 w-16 text-3xl")}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{info.company.name}</h1>
              {info.address || info.company.city ? <p className="text-sm text-muted-foreground">{info.address ? formatAddress(info.address) : info.company.city}</p> : null}
              {info.reviews ? <RatingPill reviews={info.reviews} /> : null}
            </div>
          </div>
          <p className="text-sm">{layout.service ? "Escolha os serviços e envie o pedido." : "Monte o seu pedido e envie."} A empresa confirma com você.</p>
          {status ? (
            <p className="flex w-fit items-center gap-2 rounded-full border bg-background/40 px-3 py-1 text-sm font-medium">
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${status.open ? "bg-emerald-500" : "bg-red-500"}`} />
              {status.label}
            </p>
          ) : null}
          {info.hours ? (
            <details className="text-sm">
              <summary className="w-fit cursor-pointer text-xs text-muted-foreground underline-offset-4 hover:underline">Ver os horários da semana</summary>
              <ul className="mt-2 grid max-w-xs gap-1">
                {weekRows(info.hours, info.today).map((row) => (
                  <li key={row.name} className={`flex justify-between gap-4 ${row.today ? "font-semibold" : "text-muted-foreground"}`}>
                    <span>
                      <span className="capitalize">{row.name}</span>
                      {row.today ? " (hoje)" : ""}
                    </span>
                    <span>{row.text}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
            {facts(info).map(([name, value]) => (
              <div key={name} className="rounded-xl border bg-background/40 px-3 py-2">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">{name}</dt>
                <dd className="text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <CatalogStore slug={slug} info={info} layout={layout} style={style} status={status} openedAt={serverNowMs()} />
        {info.reviews ? <ReviewsSection reviews={info.reviews} /> : null}
        <footer className="border-t pt-4 text-xs text-muted-foreground">
          <p>Pedido feito pelo Prime Ges. Seus dados vão só para {info.company.name}.</p>
        </footer>
      </main>
    </div>
  );
}
