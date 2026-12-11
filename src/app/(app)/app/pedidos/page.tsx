import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { MarkSeenButton } from "@/components/catalog/mark-seen-button";
import { formatAddress, money, paymentLabel, whatsappLink } from "@/lib/catalog/order";
import { listCatalogOrders } from "@/lib/catalog/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { canEditCompany } from "@/lib/settings/nav";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pedidos online" };

const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function CatalogOrdersPage() {
  const { company, role } = (await getCurrentCompany())!;
  const orders = await listCatalogOrders(company.id);
  const unseen = orders.filter((order) => !order.seen_at).length;

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pedidos online</h1>
          <p className="text-sm text-muted-foreground">Pedidos feitos pelos clientes no seu catálogo. Os 100 mais recentes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unseen > 1 ? <MarkSeenButton orderId={null}>Marcar todos como vistos</MarkSeenButton> : null}
          {canEditCompany(role) ? (
            <Link href="/app/configuracoes/catalogo" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Configurar o catálogo</Link>
          ) : null}
        </div>
      </div>

      {orders.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum pedido ainda. Ligue o catálogo e divulgue o link para os seus clientes.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {orders.map((order) => (
            <li key={order.id} className={cn("grid content-start gap-2 rounded-lg border p-4 [overflow-wrap:anywhere]", order.seen_at ? "bg-muted/20 text-muted-foreground" : "border-2 border-primary bg-primary/10")}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">
                  Pedido #{order.number}
                  {!order.seen_at ? <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase text-primary-foreground">Novo</span> : null}
                </h2>
                <span className="text-xs text-muted-foreground">{when.format(new Date(order.created_at))} · Catálogo online</span>
              </div>
              <p className="text-sm">{order.customer_name} · {order.customer_phone.replace(/^55/, "")}</p>
              <p className="text-sm text-muted-foreground">{formatAddress(order.customer_address)}</p>
              <ul className="grid gap-1 border-t pt-2 text-sm">
                {order.catalog_order_items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3">
                    <span className="min-w-0">{item.quantity}x {item.name}{item.unit !== "un" ? ` (${item.unit})` : ""}</span>
                    <span className="shrink-0">{money(item.quantity * item.unit_price)}</span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-0.5 border-t pt-2 text-sm">
                {Number(order.delivery_fee) > 0 ? <p className="flex justify-between"><span>Taxa de entrega</span><span>{money(order.delivery_fee)}</span></p> : null}
                <p className="flex justify-between font-semibold"><span>Total</span><span>{money(order.total)}</span></p>
                <p className="text-muted-foreground">Pagamento: {paymentLabel(order.payment_method)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={whatsappLink(order.customer_phone, `Olá, ${order.customer_name.split(" ")[0]}! Aqui é ${company.name}. Recebemos o seu pedido #${order.number}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  Falar no WhatsApp
                </a>
                {!order.seen_at ? <MarkSeenButton orderId={order.id}>Marcar como visto</MarkSeenButton> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
