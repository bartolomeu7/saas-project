import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingFlow } from "@/components/booking/booking-flow";
import { getPublicBookingInfo, serverNowMs } from "@/lib/booking/public";
import { isBookingSlug } from "@/lib/booking/validate";
import { todayDateSaoPaulo } from "@/lib/timezone";

// Cada visita lê a disponibilidade de agora; nada fica guardado em cache.
export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

/** A página de uma empresa não deve aparecer em buscadores: quem divulga o link é a própria empresa. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const info = isBookingSlug(slug) ? await getPublicBookingInfo(slug) : null;
  return {
    title: info ? `Agendar horário — ${info.company.name}` : "Agendamento",
    robots: { index: false, follow: false },
  };
}

export default async function PublicBookingPage({ params }: { params: Params }) {
  const { slug } = await params;
  // Endereço mal formado, inexistente, desligado ou de empresa sem assinatura: a mesma resposta (404).
  const info = isBookingSlug(slug) ? await getPublicBookingInfo(slug) : null;
  if (!info) notFound();

  const contact = info.company.whatsapp || info.company.phone;
  return (
    <main className="mx-auto grid max-w-xl gap-6 px-4 py-8">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{info.company.name}</h1>
        {info.company.city ? <p className="text-sm text-muted-foreground">{info.company.city}</p> : null}
        <p className="text-sm">Escolha o serviço e um horário livre. A empresa confirma o seu pedido pelo WhatsApp.</p>
        {info.settings.notice ? <p role="note" className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{info.settings.notice}</p> : null}
      </header>
      <BookingFlow slug={slug} info={info} todayIso={todayDateSaoPaulo()} openedAt={serverNowMs()} />
      <footer className="grid gap-1 border-t pt-4 text-xs text-muted-foreground">
        {contact ? <p>Contato da empresa: {contact}</p> : null}
        <p>Agendamento feito pelo Prime Ges. Seus dados vão só para {info.company.name}.</p>
      </footer>
    </main>
  );
}
