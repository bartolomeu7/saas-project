import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { BookingRequestActions } from "@/components/booking/booking-request-actions";
import { buttonVariants } from "@/components/ui/button";
import { approvedMessage, askMessage, bookingWhatsappUrl, formatPhone, formatWhen, refusedMessage } from "@/lib/booking/messages";
import { getBookingSettings, listBookingRequests, type BookingRequestRow } from "@/lib/booking/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { createSessionClient } from "@/lib/supabase/server";
import { canEditCompany } from "@/lib/settings/nav";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pedidos online" };

const STATUS_LABELS = { approved: "Aprovado", refused: "Recusado", expired: "Venceu", pending: "Aguardando" } as const;

function WhatsappLink({ row, company, kind, children }: { row: BookingRequestRow; company: string; kind: "ask" | "approved" | "refused"; children: string }) {
  const context = { name: row.name, company, service: row.service_name, when: formatWhen(row.starts_at) };
  const message = kind === "approved" ? approvedMessage(context) : kind === "refused" ? refusedMessage(context) : askMessage(context);
  return (
    <a href={bookingWhatsappUrl(row.whatsapp, message)} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
      {children}
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

export default async function BookingRequestsPage() {
  const current = (await getCurrentCompany())!;
  // tira da fila o que venceu antes de listar
  await (await createSessionClient()).rpc("expire_booking_requests");
  const [{ pending, recent }, settings] = await Promise.all([listBookingRequests(current.company.id), getBookingSettings(current.company.id)]);

  return (
    <div className="prime-module-page prime-module-page--agenda flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Operação"
        title="Pedidos online"
        description="Pedidos de horário feitos pelo seu link. Aprove para criar o agendamento; o cliente não é avisado sozinho."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/app/agenda" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>← Agenda</Link>
            {canEditCompany(current.role) ? (
              <Link href="/app/configuracoes/agendamento-online" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Configurar o link</Link>
            ) : null}
          </div>
        }
      />

      {!settings?.enabled ? (
        <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm">
          O link de agendamento está desligado: novos pedidos não chegam. {canEditCompany(current.role) ? "Ligue em Configurar o link." : "Peça ao dono para ligar."}
        </p>
      ) : null}

      <section aria-labelledby="pedidos-pendentes" className="grid gap-3">
        <h2 id="pedidos-pendentes" className="font-semibold">Aguardando resposta ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="rounded-lg border bg-card/40 p-4 text-sm text-muted-foreground">Nenhum pedido esperando. Pedidos sem resposta vencem em 48 horas.</p>
        ) : (
          <ul className="grid gap-3">
            {pending.map((row) => (
              <li key={row.id} className="grid gap-2 rounded-lg border bg-card/40 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{row.name}</p>
                  <p className="text-sm text-muted-foreground">{formatPhone(row.whatsapp)}</p>
                </div>
                <p className="text-sm">
                  {row.service_name} · <span className="first-letter:uppercase">{formatWhen(row.starts_at)}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {row.any_professional ? `Qualquer profissional (livre: ${row.professional_name ?? "—"})` : `Com ${row.professional_name ?? "—"}`}
                </p>
                {row.notes ? <p className="text-sm">Observação: {row.notes}</p> : null}
                <BookingRequestActions requestId={row.id} />
                <div>
                  <WhatsappLink row={row} company={current.company.name} kind="ask">Chamar no WhatsApp</WhatsappLink>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pedidos-recentes" className="grid gap-3">
        <h2 id="pedidos-recentes" className="font-semibold">Respondidos nos últimos 7 dias</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada por aqui ainda.</p>
        ) : (
          <ul className="grid gap-2">
            {recent.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card/40 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{row.name}</span> · {row.service_name} · <span>{formatWhen(row.starts_at)}</span>
                  {row.refusal_reason ? <span className="block text-xs text-muted-foreground">Motivo: {row.refusal_reason}</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <span className="rounded-full border px-2 py-0.5 text-xs">{STATUS_LABELS[row.status]}</span>
                  {row.status === "approved" ? <WhatsappLink row={row} company={current.company.name} kind="approved">Avisar no WhatsApp</WhatsappLink> : null}
                  {row.status === "refused" ? <WhatsappLink row={row} company={current.company.name} kind="refused">Avisar no WhatsApp</WhatsappLink> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
