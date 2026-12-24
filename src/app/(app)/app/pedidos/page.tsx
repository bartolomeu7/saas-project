import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { OrderStatusButton } from "@/components/catalog/order-status-button";
import { ReviewsPanel } from "@/components/catalog/reviews-panel";
import { siteConfig } from "@/config/site";
import { formatAddress, hasNotify, money, notifyLink, ORDER_STATUS, validPhone, paymentLabel, whatsappLink, type OrderStatus } from "@/lib/catalog/order";
import { countPendingReviews, getCatalogSlug, listCatalogOrders, listCatalogReviews } from "@/lib/catalog/queries";
import { reviewUrl } from "@/lib/catalog/reviews";
import { getCurrentCompany } from "@/lib/companies/queries";
import { canEditCompany } from "@/lib/settings/nav";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pedidos online" };

const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Cor do card e da etiqueta em cada etapa; o nome da etapa vai escrito para não depender só da cor. */
const LOOK: Record<OrderStatus, { card: string; tag: string }> = {
  novo: { card: "border-2 border-primary bg-primary/10", tag: "bg-primary text-primary-foreground" },
  visto: { card: "bg-muted/20 text-muted-foreground", tag: "bg-muted text-muted-foreground" },
  em_producao: { card: "border-2 border-amber-500 bg-amber-500/10", tag: "bg-amber-500 text-black" },
  pronto: { card: "border-2 border-cyan-500 bg-cyan-500/10", tag: "bg-cyan-500 text-black" },
  saiu_entrega: { card: "border-2 border-violet-500 bg-violet-500/15", tag: "bg-violet-600 text-white" },
  concluido: { card: "border-green-600/50 bg-green-500/5 text-muted-foreground", tag: "bg-green-700 text-white" },
};

const tabClass = (active: boolean) => cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }));

export default async function CatalogOrdersPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { company, role } = (await getCurrentCompany())!;
  const reviewsTab = (await searchParams).aba === "avaliacoes";
  const [orders, reviews, pending, slug] = await Promise.all([
    reviewsTab ? [] : listCatalogOrders(company.id),
    reviewsTab ? listCatalogReviews(company.id) : [],
    countPendingReviews(company.id),
    reviewsTab ? null : getCatalogSlug(company.id),
  ]);
  const unseen = orders.filter((order) => order.status === "novo").length;

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pedidos online</h1>
          <p className="text-sm text-muted-foreground">{reviewsTab ? "O que os clientes acharam dos pedidos concluídos. As 100 mais recentes." : "Pedidos feitos pelos clientes no seu catálogo. Os 100 mais recentes."}</p>
          {reviewsTab ? null : (
            <p className="mt-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
              Para enviar as mensagens, o WhatsApp precisa estar conectado no navegador deste dispositivo.
            </p>
          )}
          <nav aria-label="Pedidos e avaliações" className="mt-3 flex flex-wrap gap-2">
            <Link href="/app/pedidos" aria-current={reviewsTab ? undefined : "page"} className={tabClass(!reviewsTab)}>Pedidos</Link>
            <Link href="/app/pedidos?aba=avaliacoes" aria-current={reviewsTab ? "page" : undefined} className={tabClass(reviewsTab)}>
              Avaliações{pending > 0 ? ` (${pending} ${pending === 1 ? "nova" : "novas"})` : ""}
            </Link>
          </nav>
        </div>
        <div className="flex flex-wrap gap-2">
          {!reviewsTab && unseen > 1 ? <OrderStatusButton orderId={null} from="novo">Marcar todos como vistos</OrderStatusButton> : null}
          {canEditCompany(role) ? (
            <Link href="/app/configuracoes/catalogo" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Configurar o catálogo</Link>
          ) : null}
        </div>
      </div>

      {reviewsTab ? (
        <ReviewsPanel reviews={reviews} canModerate={canEditCompany(role)} />
      ) : orders.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum pedido ainda. Ligue o catálogo e divulgue o link para os seus clientes.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {orders.map((order) => {
            const step = ORDER_STATUS[order.status];
            return (
            <li key={order.id} className={cn("grid content-start gap-2 rounded-lg border p-4 [overflow-wrap:anywhere]", LOOK[order.status].card)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">
                  Pedido #{order.number}
                  <span className={cn("ml-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase", LOOK[order.status].tag)}>{step.label}</span>
                </h2>
                <span className="text-xs text-muted-foreground">{when.format(new Date(order.created_at))} · Catálogo online</span>
              </div>
              <p className="text-sm">{order.customer_name} · {order.customer_phone.replace(/^55/, "")}</p>
              <p className="text-sm text-muted-foreground">{formatAddress(order.customer_address)}</p>
              <ul className="grid gap-1 border-t pt-2 text-sm">
                {order.catalog_order_items.map((item) => (
                  <li key={item.id}>
                    <div className="flex justify-between gap-3">
                      <span className="min-w-0">{item.quantity}x {item.name}{item.unit !== "un" ? ` (${item.unit})` : ""}</span>
                      <span className="shrink-0">{money(item.quantity * item.unit_price)}</span>
                    </div>
                    {item.note ? <p className="text-xs text-muted-foreground">Obs.: {item.note}</p> : null}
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
                {hasNotify(order.status) ? (
                  validPhone(order.customer_phone) ? (
                    <a href={notifyLink(order.status, order.number, order.customer_phone, slug ? reviewUrl(siteConfig.url, slug, order.review_token) : undefined)!} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                      Avisar cliente
                    </a>
                  ) : (
                    <span aria-disabled="true" title="Pedido sem telefone do cliente" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none opacity-50")}>Avisar cliente</span>
                  )
                ) : null}
                {step.action ? <OrderStatusButton key={order.status} orderId={order.id} from={order.status}>{step.action}</OrderStatusButton> : null}
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
