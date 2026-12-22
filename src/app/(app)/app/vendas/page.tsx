import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { listSales, getSaleStats, resolveSalePeriodRange } from "@/lib/sales/queries";
import { getSaleSegmentHints } from "@/config/sale-segments";
import { formatDate } from "@/lib/format";
import { SaleSearch } from "@/components/app/sale-search";
import { SaleFilters } from "@/components/app/sale-filters";
import { SaleStats } from "@/components/app/sale-stats";
import { SaleTable } from "@/components/app/sale-table";
import { EmptyState } from "@/components/app/empty-state";
import { ListSummary, ListToolbar } from "@/components/app/list-toolbar";
import { Pagination } from "@/components/app/pagination";
import type { SaleStatus, SalePaymentStatus } from "@/types/sale";
import type { SalePeriod } from "@/lib/sales/queries";
import { cap, moduleName, nicheTexts, nouns } from "@/config/niche-labels";

export async function generateMetadata(): Promise<Metadata> {
  const current = await getCurrentCompany();
  return { title: moduleName(current?.company.niche, "/app/vendas", "Vendas").label };
}

function parseStatus(value?: string): SaleStatus | "all" {
  return value === "draft" || value === "completed" || value === "cancelled" || value === "courtesy" ? value : "all";
}

function parsePaymentStatus(value?: string): SalePaymentStatus | "all" {
  return value === "pending" || value === "paid" ? value : "all";
}

function parsePeriod(value?: string): SalePeriod {
  return value === "today" ||
    value === "7d" ||
    value === "30d" ||
    value === "month" ||
    value === "year" ||
    value === "custom"
    ? value
    : "all";
}

export default async function SalesPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    paymentStatus?: string;
    period?: string;
    from?: string;
    to?: string;
    base?: string;
    page?: string;
  }>;
}) {
  const searchParams = await searchParamsPromise;
  const current = (await getCurrentCompany())!;
  const user = await getCurrentUser();
  const companyId = current.company.id;
  const hints = getSaleSegmentHints(current.company.business_type, current.company.niche);
  const texts = nicheTexts(current.company.niche);
  const word = nouns(current.company.niche);

  const q = searchParams?.q ?? "";
  const status = parseStatus(searchParams?.status);
  const paymentStatus = parsePaymentStatus(searchParams?.paymentStatus);
  const period = parsePeriod(searchParams?.period);
  const range = resolveSalePeriodRange(period, searchParams?.from, searchParams?.to);
  const page = Math.max(1, Number(searchParams?.page) || 1);
  // vindo dos Relatórios: o total precisa bater, então vale a data da conclusão (só faz sentido para concluídas)
  const byCompletion = searchParams?.base === "conclusao" && status === "completed";

  const [stats, result] = await Promise.all([
    getSaleStats(companyId, range.from, range.to),
    listSales({
      companyId,
      search: q,
      status,
      paymentStatus,
      from: range.from,
      to: range.to,
      dateField: byCompletion ? "completed_at" : "sold_at",
      page,
    }),
  ]);

  const hasAnySale = stats.totalInPeriod > 0 || result.total > 0;

  return (
    <div className="prime-module-page prime-module-page--vendas flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        title={moduleName(current.company.niche, "/app/vendas", "Vendas").label}
        description={texts.salesDescription ?? "Acompanhe e registre as vendas da sua empresa."}
        actions={
          <Link href="/app/vendas/nova" className={cn(buttonVariants(), "shrink-0")}>
            + {hints.newSaleLabel}
          </Link>
        }
      />

      {!hasAnySale && !q && status === "all" && paymentStatus === "all" && period === "all" ? (
        <EmptyState
          title={texts.salesEmptyTitle ?? "Você ainda não possui vendas."}
          description={texts.salesEmptyDescription ?? "Registre sua primeira venda para começar a acompanhar o desempenho da empresa."}
          actionLabel={hints.newSaleLabel}
          actionHref="/app/vendas/nova"
        />
      ) : (
        <>
          {/* vindo dos Relatórios, a lista é das concluídas: o primeiro cartão conta as abertas, e precisa dizer isso */}
          <SaleStats stats={stats} masculine={word.g === "o"} totalLabel={byCompletion ? `${cap(word.sales)} abert${word.g}s no período` : `${cap(word.sales)} no período`} />

          {byCompletion && range.from && range.to ? (
            <p role="status" className="rounded-lg border border-border bg-card/40 px-4 py-3 text-sm text-muted-foreground">
              {cap(word.sales)} concluíd{word.g}s de {formatDate(range.from)} a {formatDate(range.to)}, pela data da conclusão.{" "}
              <Link href="/app/vendas" className="font-medium text-primary hover:underline">Limpar filtro</Link>
            </p>
          ) : null}

          <ListToolbar className="sm:flex-col sm:items-stretch">
            <SaleSearch />
            <SaleFilters masculine={word.g === "o"} />
          </ListToolbar>

          {result.sales.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              {word.g === "o" ? "Nenhum" : "Nenhuma"} {word.sale} encontrad{word.g} com esses filtros.
            </p>
          ) : (
            <>
              <ListSummary page={result.page} pageSize={result.pageSize} total={result.total} itemLabel={word.sale} itemLabelPlural={word.sales} />
              <SaleTable
                sales={result.sales}
                currentRole={current.role}
                currentUserId={user?.id ?? null}
                noun={word.sale}
                masculine={word.g === "o"}
              />
              <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                basePath="/app/vendas"
                itemLabel={word.sale}
                itemLabelPlural={word.sales}
                searchParams={{
                  q: searchParams?.q,
                  status: searchParams?.status,
                  paymentStatus: searchParams?.paymentStatus,
                  period: searchParams?.period,
                  from: searchParams?.from,
                  to: searchParams?.to,
                  base: searchParams?.base,
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
