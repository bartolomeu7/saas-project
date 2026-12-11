import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { CatalogStore } from "@/components/catalog/catalog-store";
import { serverNowMs } from "@/lib/booking/public";
import { nicheFromBusinessType } from "@/config/niches";
import { catalogBackground, catalogLayout, isCatalogSlug } from "@/lib/catalog/order";
import { getCatalogInfo } from "@/lib/catalog/public";

// Preços e produtos de agora; nada fica guardado em cache.
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** A página de uma empresa não deve aparecer em buscadores: quem divulga o link é a própria empresa. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const info = isCatalogSlug(slug) ? await getCatalogInfo(slug) : null;
  return { title: info ? `Pedidos — ${info.company.name}` : "Catálogo indisponível", robots: { index: false, follow: false } };
}

export default async function PublicCatalogPage({ params }: { params: Params }) {
  const { slug } = await params;
  // Endereço mal formado, inexistente, desligado ou de empresa sem assinatura: a mesma resposta.
  const info = isCatalogSlug(slug) ? await getCatalogInfo(slug) : null;
  if (!info) notFound();

  const layout = catalogLayout(info.company.niche ?? nicheFromBusinessType(info.company.business_type));
  const background = catalogBackground(info.background);

  return (
    <div className={`${background.light ? "light" : ""} min-h-screen bg-background text-foreground`} style={{ "--background": background.hsl } as CSSProperties}>
      <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8">
        <header className="grid gap-3">
          <div className="flex items-center gap-3">
            {info.company.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/loja/${slug}/logo?v=${info.company.logo}`} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-white object-contain p-1" />
            ) : null}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{info.company.name}</h1>
              {info.company.city ? <p className="text-sm text-muted-foreground">{info.company.city}</p> : null}
            </div>
          </div>
          <p className="text-sm">{layout.service ? "Escolha os serviços e envie o pedido." : "Monte o seu pedido e envie."} A empresa confirma com você.</p>
        </header>
        <CatalogStore slug={slug} info={info} layout={layout} openedAt={serverNowMs()} />
        <footer className="border-t pt-4 text-xs text-muted-foreground">
          <p>Pedido feito pelo Prime Ges. Seus dados vão só para {info.company.name}.</p>
        </footer>
      </main>
    </div>
  );
}
