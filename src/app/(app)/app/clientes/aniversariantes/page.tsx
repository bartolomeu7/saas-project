import type { Metadata } from "next";
import Link from "next/link";
import { Cake, MessageCircle } from "lucide-react";
import { getCurrentCompany } from "@/lib/companies/queries";
import { listCustomerBirthdays } from "@/lib/customers/queries";
import { birthdayLink, upcomingBirthdays } from "@/lib/customers/birthdays";
import { todayDateSaoPaulo } from "@/lib/timezone";
import { getMessageTemplates } from "@/lib/messages/queries";
import { canEditCompany } from "@/lib/settings/nav";
import { EmptyState } from "@/components/app/empty-state";

export const metadata: Metadata = { title: "Aniversariantes" };

const WHEN = (days: number) => (days === 0 ? "Hoje" : days === 1 ? "Amanhã" : `Em ${days} dias`);

export default async function BirthdaysPage() {
  const current = (await getCurrentCompany())!;
  const [rows, templates] = await Promise.all([listCustomerBirthdays(current.company.id), getMessageTemplates(current.company.id)]);
  const list = upcomingBirthdays(rows, todayDateSaoPaulo());

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div>
        <Link href="/app/clientes" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← Voltar para Clientes
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Aniversariantes</h1>
        <p className="text-sm text-muted-foreground">Clientes ativos que fazem aniversário de hoje até os próximos 30 dias.</p>
        {canEditCompany(current.role) ? <Link href="/app/configuracoes/mensagens" className="text-sm text-primary hover:underline">Editar a mensagem de parabéns</Link> : null}
      </div>

      {list.length ? (
        <ul className="divide-y rounded-xl border border-border bg-card/40">
          {list.map((customer) => {
            const link = birthdayLink(customer.whatsapp, customer.name, current.company.name, templates.birthday);
            return (
              <li key={customer.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/app/clientes/${customer.id}`} className="font-medium hover:underline">{customer.name}</Link>
                  <p className="text-sm text-muted-foreground">
                    <span className={customer.daysUntil === 0 ? "font-semibold text-foreground" : undefined}>{WHEN(customer.daysUntil)}</span>
                    {" · "}{customer.day}
                    {customer.turning ? ` · faz ${customer.turning} anos` : ""}
                    {customer.phone ? ` · ${customer.phone}` : ""}
                  </p>
                </div>
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-medium hover:bg-emerald-500/20">
                    <MessageCircle aria-hidden className="h-4 w-4" />
                    Dar parabéns no WhatsApp
                    <span className="sr-only"> para {customer.name} (abre em nova aba)</span>
                  </a>
                ) : (
                  <span className="text-xs text-muted-foreground">Sem WhatsApp válido</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={Cake} title="Nenhum aniversário nos próximos 30 dias." description="Aparecem aqui os clientes com data de nascimento no cadastro." />
      )}
    </div>
  );
}
