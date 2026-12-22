import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { getSaleById } from "@/lib/sales/queries";
import { getSaleSegmentHints } from "@/config/sale-segments";
import { cap, nouns } from "@/config/niche-labels";
import { getNicheProfile } from "@/config/niches";
import { listAuditLogsForEntity } from "@/lib/audit/queries";
import { getLoyaltySettings, getLoyaltyAccount } from "@/lib/loyalty/queries";
import { calculateMarginPercentage, saleBalanceDue } from "@/types/sale";
import { SaleStatusBadge } from "@/components/app/sale-status-badge";
import { todayDateSaoPaulo } from "@/lib/timezone";
import { CustomerPicker } from "@/components/app/customer-picker";
import { ProductPicker } from "@/components/app/product-picker";
import { ServicePicker } from "@/components/app/service-picker";
import { SaleItemsTable } from "@/components/app/sale-items-table";
import { SaleSummaryCard } from "@/components/app/sale-summary-card";
import { UseLoyaltyPointsCard } from "@/components/app/use-loyalty-points-card";
import { SalePaymentForm } from "@/components/app/sale-payment-form";
import { SalePaymentList } from "@/components/app/sale-payment-list";
import { CompleteSaleButton, CourtesySaleForm } from "@/components/app/complete-sale-button";
import { CancelSaleButton } from "@/components/app/cancel-sale-button";
import { SaleHistoryList } from "@/components/app/sale-history-list";
import { ConfirmActionForm } from "@/components/app/confirm-dialog";
import { discardDraftSaleAction } from "@/lib/sales/actions";
import { formatDate, formatPercent } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const current = await getCurrentCompany();
  return { title: cap(nouns(current?.company.niche).sale) };
}

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function saleNumber(id: string): string {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

export default async function SaleDetailPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const current = (await getCurrentCompany())!;
  const user = await getCurrentUser();

  const sale = await getSaleById(current.company.id, params.id);
  if (!sale) {
    notFound();
  }

  const hints = getSaleSegmentHints(current.company.business_type, current.company.niche);
  const word = nouns(current.company.niche);
  const profile = getNicheProfile(current.company.niche);
  const usesAgenda = profile.slug === "generico" || profile.recommended_modules.includes("agenda");
  const auditLogs = await listAuditLogsForEntity(current.company.id, "sale", sale.id);

  const isDraft = sale.status === "draft";
  const isCompleted = sale.status === "completed";
  // Dono/admin mexem em qualquer venda; funcionário só na própria (o banco repete a regra).
  const canManage = current.role === "owner" || current.role === "admin" || sale.user_id === user?.id;
  const isCourtesy = sale.status === "courtesy";
  const canCancel = (isCompleted || isCourtesy) && canManage;
  const canCourtesy = current.role === "owner" || current.role === "admin";

  const due = saleBalanceDue(sale.total_amount, sale.payments);
  const hasBalance = due > 0 && (isDraft || isCompleted);

  const marginPercentage = calculateMarginPercentage(sale.estimated_margin, sale.total_amount);

  // Só busca fidelidade quando existe alguma chance real de mostrar o
  // card: rascunho + cliente selecionado. loyaltySettings.enabled=false
  // (ou nunca configurado) esconde o card por completo — ver "QUANDO
  // MOSTRAR" na Etapa 1D.6C.
  const loyaltySettings =
    isDraft && sale.customer_id ? await getLoyaltySettings(current.company.id) : null;
  const loyaltyAccount =
    isDraft && sale.customer_id && loyaltySettings?.enabled
      ? await getLoyaltyAccount(current.company.id, sale.customer_id)
      : null;
  const showLoyaltyCard = isDraft && !!sale.customer_id && !!loyaltySettings?.enabled;

  const productPicker = <ProductPicker key="products" saleId={sale.id} />;
  const servicePicker = <ServicePicker key="services" saleId={sale.id} />;
  // sem o módulo Serviços ligado (menu sem ele), a busca de serviço some da venda
  const servicesOn = !(current.company.disabled_modules ?? []).includes("servicos");
  const pickers = !servicesOn
    ? [productPicker]
    : hints.priority === "services"
      ? [servicePicker, productPicker]
      : [productPicker, servicePicker];

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div>
        <Link
          href="/app/vendas"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para {cap(word.sales)}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{cap(word.sale)} {saleNumber(sale.id)}</h1>
          <SaleStatusBadge status={sale.status} masculine={word.g === "o"} />
        </div>
        <p className="text-sm text-muted-foreground">
          {formatDate(sale.sold_at)} · Responsável: {sale.user_name ?? "—"}
          {sale.customer_name ? ` · Cliente: ${sale.customer_name}` : " · Sem cliente"}
        </p>
        {/* lançada depois, com a data do atendimento */}
        {todayDateSaoPaulo(new Date(sale.created_at)) > todayDateSaoPaulo(new Date(sale.sold_at)) && (
          <p className="mt-1 text-sm text-muted-foreground">Lançada em {formatDate(sale.created_at)} com a data do atendimento.</p>
        )}
        {isCourtesy && (
          <p className="mt-1 text-sm text-muted-foreground">Cortesia, sem cobrança · Motivo: {sale.courtesy_reason}</p>
        )}
        {sale.status === "cancelled" && (
          <p className="mt-1 text-sm text-destructive">
            Cancelada em {sale.cancelled_at ? formatDate(sale.cancelled_at) : "—"}
            {sale.cancelled_reason ? ` · Motivo: ${sale.cancelled_reason}` : ""}
          </p>
        )}
      </div>

      {canCancel && (
        <div>
          <CancelSaleButton saleId={sale.id} noun={word.sale} agenda={usesAgenda} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {isDraft && (
            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Cliente</h2>
              <CustomerPicker
                saleId={sale.id}
                currentCustomerName={sale.customer_name}
                loyaltyPointsRedeemed={sale.loyalty_points_redeemed}
              />
            </div>
          )}

          {isDraft && (
            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Adicionar item</h2>
              <div className="flex flex-col gap-4">{pickers}</div>
            </div>
          )}

          <div>
            <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Itens</h2>
            <SaleItemsTable saleId={sale.id} items={sale.items} editable={isDraft} />
          </div>

          {showLoyaltyCard && loyaltyAccount && (
            <UseLoyaltyPointsCard
              saleId={sale.id}
              settings={loyaltySettings!}
              account={loyaltyAccount}
              loyaltyPointsRedeemed={sale.loyalty_points_redeemed}
              loyaltyDiscountAmount={sale.loyalty_discount_amount}
            />
          )}

          {/* venda cancelada mantém os pagamentos (estornados) à vista, sem formulário */}
          {!isCourtesy && (sale.status !== "cancelled" || sale.payments.length > 0) && (
            <div className="rounded-lg border border-border bg-card p-6">
              <h2 className="mb-4 text-sm font-semibold text-foreground">Pagamento</h2>
              <div className="flex flex-col gap-4">
                <SalePaymentList payments={sale.payments} removableFrom={isDraft && canManage ? sale.id : undefined} />
                {hasBalance && (
                  <p className="text-sm font-medium text-foreground">Falta receber {formatMoney(due)}</p>
                )}
                {sale.status !== "cancelled" && (due > 0.005 || (isDraft && sale.payments.length === 0)) && <SalePaymentForm key={sale.payments.filter((p) => p.status === "refunded").length} saleId={sale.id} due={due} />}
              </div>
            </div>
          )}

          {isDraft && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-6">
              <h2 className="mb-3 text-sm font-semibold text-foreground">Concluir</h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Ao concluir, o estoque dos produtos é baixado e {word.g === "o" ? "o" : "a"} {word.sale} não pode mais ser
                editad{word.g} — apenas cancelad{word.g}.
              </p>
              {hasBalance && (
                <p className="mb-3 text-sm text-foreground">
                  Ainda faltam {formatMoney(due)}. Se concluir agora, {word.g === "o" ? "o" : "a"} {word.sale} fica com pagamento pendente.
                </p>
              )}
              {/* key: qualquer mudança na venda limpa o aviso da tentativa anterior */}
              <CompleteSaleButton key={sale.updated_at} saleId={sale.id} noun={word.sale} />
              {canCourtesy && (
                <div className="mt-4">
                  <CourtesySaleForm key={sale.updated_at} saleId={sale.id} />
                </div>
              )}
              {canManage && (
                <div className="mt-4">
                  <ConfirmActionForm
                    action={discardDraftSaleAction.bind(null, sale.id)}
                    label="Descartar rascunho"
                    title="Descartar este rascunho?"
                    description={`${word.g === "o" ? "O" : "A"} ${word.sale} fica registrad${word.g} como cancelad${word.g} e o estoque não muda. Se houver pagamento, remova antes.`}
                    destructive
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <SaleSummaryCard sale={sale} editable={isDraft} />

          {isCompleted && (
            <div className="rounded-lg border border-dashed border-border bg-card/40 p-4 text-xs text-muted-foreground">
              Margem estimada — não considera despesas operacionais, impostos ou taxas.
              {marginPercentage !== null && ` (${formatPercent(marginPercentage)} sobre o total)`}
            </div>
          )}

          <div className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-sm font-semibold text-foreground">Histórico</h2>
            <SaleHistoryList logs={auditLogs} noun={word.sale} masculine={word.g === "o"} />
          </div>
        </div>
      </div>
    </div>
  );
}
