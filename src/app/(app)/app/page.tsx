import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDollarSign,
  Package,
  Plus,
  ShoppingCart,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { getCurrentProfile } from "@/lib/auth/session";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCustomerStats, getRecentCustomers } from "@/lib/customers/queries";
import { getProductStats } from "@/lib/products/queries";
import { getServiceStats } from "@/lib/services/queries";
import { getSaleStats, getSalesRevenueByDay, listSales, resolveSalePeriodRange } from "@/lib/sales/queries";
import { getSaleSegmentHints } from "@/config/sale-segments";
import { nicheTexts, nouns, productGender } from "@/config/niche-labels";
import { RevenueGoalProgress } from "@/components/app/revenue-goal-progress";
import { getCurrentRevenueGoal } from "@/lib/reports/goal-queries";
import { monthName } from "@/lib/reports/goal";
import { can } from "@/lib/permissions/matrix";
import { todayDateSaoPaulo } from "@/lib/timezone";
import { getCurrentOpenCashRegister } from "@/lib/cash-register/queries";
import { staleCashDays, staleCashText } from "@/lib/cash-register/stale";
import { QuickActions } from "@/components/app/quick-actions";
import { NicheModules } from "@/components/app/niche-modules";
import { getNicheProfile } from "@/config/niches";
import { BarChart } from "@/components/admin/admin-charts";
import { SaleStatusBadge } from "@/components/app/sale-status-badge";

export const metadata: Metadata = {
  title: "Dashboard",
};

function money(value: number) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/** Data de hoje no fuso do negócio (dado real, não uma afirmação de status). */
function todayLabel() {
  return new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  });
}

function firstName(fullName?: string | null) {
  return fullName?.trim().split(" ")[0] ?? "";
}

function ProgressStep({
  done,
  label,
  href,
}: {
  done: boolean;
  label: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="prime-onboarding-step group"
      data-done={done ? "true" : "false"}
    >
      <span className="prime-onboarding-icon" aria-hidden="true">
        {done ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {done ? "Concluído" : "Próximo passo"}
        </span>
      </span>
      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export default async function DashboardPage() {
  const [current, profile] = await Promise.all([
    getCurrentCompany(),
    getCurrentProfile(),
  ]);

  // O layout também redireciona quem não tem empresa, mas página e layout
  // renderizam em paralelo: sem esta guarda a página estourava antes do redirect.
  if (!current) {
    redirect("/onboarding");
  }

  const company = current.company;
  const monthRange = resolveSalePeriodRange("month");
  const canSeeGoal = can(current.role, "reports.view");
  const today = todayDateSaoPaulo();
  const [customerStats, productStats, serviceStats, saleStats, recentCustomers, dailyRevenue, recentSales, goal] =
    await Promise.all([
      getCustomerStats(company.id),
      getProductStats(company.id),
      getServiceStats(company.id),
      getSaleStats(company.id, monthRange.from, monthRange.to),
      getRecentCustomers(company.id, 5),
      monthRange.from && monthRange.to
        ? getSalesRevenueByDay(company.id, monthRange.from, monthRange.to)
        : Promise.resolve([]),
      listSales({ companyId: company.id, status: "open", pageSize: 5 }),
      // o Dashboard continua abrindo se só a meta falhar: o cartão é que some
      canSeeGoal ? getCurrentRevenueGoal(company.id).catch(() => null) : Promise.resolve(null),
    ]);

  const saleHints = getSaleSegmentHints(company.business_type, company.niche);
  const niche = getNicheProfile(company.niche);
  const words = nicheTexts(company.niche);
  const salesName = words.salesName ?? "Vendas";
  const word = nouns(company.niche);
  const productsName = words.productsName ?? "Produtos";
  const productsCount = words.productsCount ?? "produto(s)";
  const off = new Set(company.disabled_modules ?? []);
  const hasProducts = !off.has("produtos");
  const hasServices = !off.has("servicos");
  // caixa esquecido aberto de um dia para o outro: a conferência do dinheiro perde o sentido
  const openCash = off.has("caixa") ? null : await getCurrentOpenCashRegister(company.id).catch(() => null);
  const staleCash = openCash && staleCashDays(openCash.opened_at) > 0 ? openCash : null;
  const lowStock = hasProducts ? productStats.lowStock : 0;
  const outOfStock = hasProducts ? productStats.outOfStock : 0;
  const greeting = firstName(profile?.full_name) ? `Olá, ${firstName(profile?.full_name)}.` : "Olá.";
  const completedSetup = [
    customerStats.total > 0,
    productStats.total > 0 || serviceStats.total > 0,
    saleStats.completedCount > 0,
  ].filter(Boolean).length;

  const setupDone = completedSetup === 3;

  const attentionCount =
    lowStock + outOfStock + (customerStats.total === 0 ? 1 : 0) + (staleCash ? 1 : 0);

  return (
    <div className="prime-dashboard mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <section className="prime-dashboard-hero">
        <div className="min-w-0">
          <span className="prime-dashboard-eyebrow">
            <Sparkles className="h-3.5 w-3.5" />
            Visão operacional{company.niche_custom ? ` · ${company.niche_custom}` : ""}
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {greeting} {niche.welcome_title}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {niche.welcome_subtitle || `O que está acontecendo na ${company.name} hoje.`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground first-letter:uppercase">{todayLabel()}</p>
        </div>
        {/* Atalhos no topo (antes ficavam num painel solto no meio da página). */}
        <div className="prime-dashboard-actions" aria-label="Atalhos">
          <QuickActions businessType={company.business_type} niche={company.niche} order={niche.shortcut_order} disabled={company.disabled_modules} />
        </div>
      </section>

      <NicheModules profile={niche} role={current.role} disabled={company.disabled_modules} />

      <section aria-labelledby="dashboard-kpis">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="dashboard-kpis" className="prime-dashboard-section-title">
            Hoje e este mês
          </h2>
          <span className="text-xs text-muted-foreground">Dados reais da empresa</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article className="prime-kpi-card">
            <div className="prime-kpi-icon"><ShoppingCart className="h-4 w-4" /></div>
            <p>{salesName} no mês</p>
            <strong>{saleStats.completedCount}</strong>
            <span>concluíd{word.g}s no mês</span>
          </article>
          <article className="prime-kpi-card">
            <div className="prime-kpi-icon"><CircleDollarSign className="h-4 w-4" /></div>
            <p>Faturamento</p>
            <strong>{money(saleStats.revenue)}</strong>
            <span>{word.sales} concluíd{word.g}s no mês</span>
          </article>
          <article className="prime-kpi-card">
            <div className="prime-kpi-icon"><Users className="h-4 w-4" /></div>
            <p>Clientes ativos</p>
            <strong>{customerStats.active}</strong>
            <span>{customerStats.recent} novos nos últimos 7 dias</span>
          </article>
          <article className="prime-kpi-card" data-alert={attentionCount > 0 ? "true" : "false"}>
            <div className="prime-kpi-icon"><AlertTriangle className="h-4 w-4" /></div>
            <p>Atenção</p>
            <strong>{attentionCount}</strong>
            <span>
              {attentionCount === 0
                ? "Nenhum ponto crítico"
                : "itens para revisar agora"}
            </span>
          </article>
        </div>
      </section>

      <section className={setupDone ? "grid gap-4" : "grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,.9fr)]"}>
        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div>
              <p className="prime-panel-eyebrow">Atenção</p>
              <h2>O que merece uma ação</h2>
            </div>
            <AlertTriangle className="h-4 w-4 text-warning" />
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {outOfStock > 0 && (
              <Link href="/app/produtos?stock=out" className="prime-attention-item">
                <span className="prime-attention-icon prime-attention-danger"><Package className="h-4 w-4" /></span>
                <span><strong>{productStats.outOfStock} {productsCount} sem estoque</strong><small>Revisar estoque</small></span>
                <ArrowRight className="ml-auto h-4 w-4" />
              </Link>
            )}
            {lowStock > 0 && (
              <Link href="/app/produtos?stock=low" className="prime-attention-item">
                <span className="prime-attention-icon"><Package className="h-4 w-4" /></span>
                <span><strong>{productStats.lowStock} {productsCount} com estoque baixo</strong><small>Ver {productsName.toLowerCase()}</small></span>
                <ArrowRight className="ml-auto h-4 w-4" />
              </Link>
            )}
            {staleCash && (
              <Link href="/app/caixa" className="prime-attention-item">
                <span className="prime-attention-icon prime-attention-danger"><CircleDollarSign className="h-4 w-4" /></span>
                <span><strong>Caixa {staleCashText(staleCash.opened_at)}</strong><small>Confira o dinheiro e feche o dia</small></span>
                <ArrowRight className="ml-auto h-4 w-4" />
              </Link>
            )}
            {customerStats.total === 0 && (
              <Link href="/app/clientes/novo" className="prime-attention-item">
                <span className="prime-attention-icon"><Users className="h-4 w-4" /></span>
                <span><strong>Cadastre o primeiro cliente</strong><small>Começar relacionamento</small></span>
                <ArrowRight className="ml-auto h-4 w-4" />
              </Link>
            )}
            {outOfStock === 0 && lowStock === 0 && !staleCash && customerStats.total > 0 && (
              <div className="prime-attention-empty sm:col-span-2">
                <CheckCircle2 className="h-5 w-5 text-success" />
                <span><strong>Nenhum alerta operacional</strong><small>Não encontramos estoque crítico ou ausência de clientes.</small></span>
              </div>
            )}
          </div>
        </div>

        {!setupDone && (
        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div>
              <p className="prime-panel-eyebrow">Configuração</p>
              <h2>Primeiros passos</h2>
            </div>
            <span className="prime-progress-value">{completedSetup}/3</span>
          </div>
          <div className="prime-progress-track" aria-label={`${completedSetup} de 3 etapas concluídas`}>
            <span style={{ width: `${(completedSetup / 3) * 100}%` }} />
          </div>
          <div className="mt-3 space-y-1">
            <ProgressStep done={customerStats.total > 0} label="Cadastrar cliente" href="/app/clientes/novo" />
            {hasProducts || hasServices ? (
              <ProgressStep done={productStats.total > 0 || serviceStats.total > 0} label="Cadastrar produto ou serviço" href={hasProducts && (productStats.total > 0 || !hasServices) ? "/app/produtos" : "/app/servicos"} />
            ) : null}
            <ProgressStep done={saleStats.completedCount > 0} label={saleHints.newSaleLabel} href="/app/vendas/nova" />
          </div>
        </div>
        )}
      </section>

      {goal === null ? null : (
        <section className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div><p className="prime-panel-eyebrow">Meta</p><h2>Meta de {monthName(today)}</h2></div>
            <Link href="/app/relatorios" className="prime-panel-link">Ver relatório <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-4">
            <RevenueGoalProgress target={goal} revenue={saleStats.revenue} today={today} />
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,.75fr)]">
        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div>
              <p className="prime-panel-eyebrow">Operação</p>
              <h2>Desempenho do mês</h2>
            </div>
            <Link href="/app/vendas" className="prime-panel-link">Ver {word.sales} <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="prime-mini-stat"><span>Concluíd{word.g}s</span><strong>{saleStats.completedCount}</strong></div>
            <div className="prime-mini-stat"><span>Ticket médio</span><strong>{saleStats.averageTicket === null ? "—" : money(saleStats.averageTicket)}</strong></div>
            <div className="prime-mini-stat"><span>Cancelad{word.g}s</span><strong>{saleStats.cancelledCount}</strong></div>
          </div>
          <div className="mt-5">
            <p className="prime-panel-eyebrow mb-2">Faturamento por dia · {word.sales} concluíd{word.g}s</p>
            <BarChart
              title={`Faturamento por dia, ${word.sales} concluíd${word.g}s neste mês`}
              valueLabel="Faturamento"
              height={160}
              data={dailyRevenue.map((point) => ({
                label: point.label,
                value: point.value,
                detail: `${money(point.value)} · ${point.count} ${point.count === 1 ? word.sale : word.sales}`,
              }))}
            />
          </div>
        </div>

        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div>
              <p className="prime-panel-eyebrow">Catálogo</p>
              <h2>Saúde da operação</h2>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {hasProducts ? <Link href="/app/produtos?status=active" className="prime-health-row"><Package className="h-4 w-4" /><span>{productsName} {productGender(company.niche).f ? "ativas" : "ativos"}</span><strong>{productStats.active}</strong></Link> : null}
            {hasServices ? <Link href="/app/servicos?status=active" className="prime-health-row"><Wrench className="h-4 w-4" /><span>Serviços ativos</span><strong>{serviceStats.active}</strong></Link> : null}
            <Link href="/app/clientes?status=active" className="prime-health-row"><Users className="h-4 w-4" /><span>Clientes ativos</span><strong>{customerStats.active}</strong></Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div><p className="prime-panel-eyebrow">{salesName}</p><h2>Mais recentes</h2></div>
            <Link href="/app/vendas" className="prime-panel-link">Abrir <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-3 divide-y divide-border">
            {recentSales.sales.length > 0 ? recentSales.sales.map((sale) => (
              <Link key={sale.id} href={`/app/vendas/${sale.id}`} className="prime-customer-row">
                <span className="prime-customer-avatar"><ShoppingCart className="h-3.5 w-3.5" /></span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{sale.customer_name ?? "Cliente não informado"}</strong>
                  <small>{new Date(sale.sold_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" })} · {money(sale.total_amount)}</small>
                </span>
                <SaleStatusBadge status={sale.status} masculine={word.g === "o"} />
              </Link>
            )) : (
              <div className="prime-inline-empty">
                <ShoppingCart className="h-5 w-5" />
                <span><strong>Nenhuma venda registrada</strong><small>Registre o primeiro atendimento para ver o histórico aqui.</small></span>
              </div>
            )}
          </div>
        </div>

        <div className="prime-dashboard-panel">
          <div className="prime-panel-heading">
            <div><p className="prime-panel-eyebrow">Clientes</p><h2>Mais recentes</h2></div>
            <Link href="/app/clientes" className="prime-panel-link">Abrir <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-3 divide-y divide-border">
            {recentCustomers.length > 0 ? recentCustomers.map((customer) => (
              <Link key={customer.id} href={`/app/clientes/${customer.id}`} className="prime-customer-row">
                <span className="prime-customer-avatar">{customer.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1"><strong className="block truncate">{customer.name}</strong><small>{customer.email || customer.phone || "Cliente cadastrado"}</small></span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            )) : (
              <div className="prime-inline-empty">
                <Users className="h-5 w-5" />
                <span><strong>Nenhum cliente cadastrado</strong><small>Cadastre o primeiro para começar.</small></span>
              </div>
            )}
          </div>
        </div>

      </section>
    </div>
  );
}
