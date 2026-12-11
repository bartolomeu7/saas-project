import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogStore } from "@/components/catalog/catalog-store";
import { serverNowMs } from "@/lib/booking/public";
import { isCatalogSlug } from "@/lib/catalog/order";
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

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{info.company.name}</h1>
        {info.company.city ? <p className="text-sm text-muted-foreground">{info.company.city}</p> : null}
        <p className="text-sm">Monte o seu pedido e envie. A empresa confirma com você.</p>
      </header>
      <CatalogStore slug={slug} info={info} openedAt={serverNowMs()} />
      <footer className="border-t pt-4 text-xs text-muted-foreground">
        <p>Pedido feito pelo Prime Ges. Seus dados vão só para {info.company.name}.</p>
      </footer>
    </main>
  );
}
