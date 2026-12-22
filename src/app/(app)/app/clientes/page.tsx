import { moduleTitle } from "@/lib/companies/module-title";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentCompany } from "@/lib/companies/queries";
import { usesVehicles } from "@/config/niches";
import { getCustomerStats, listCustomers } from "@/lib/customers/queries";
import { CustomerSearch } from "@/components/app/customer-search";
import { CustomerFilters } from "@/components/app/customer-filters";
import { CustomerStats } from "@/components/app/customer-stats";
import { CustomerTable } from "@/components/app/customer-table";
import { EmptyState } from "@/components/app/empty-state";
import { ListSummary, ListToolbar } from "@/components/app/list-toolbar";
import { Pagination } from "@/components/app/pagination";
import type { CustomerStatus } from "@/types/customer";
import { moduleName } from "@/config/niche-labels";

export const generateMetadata = () => moduleTitle("/app/clientes", "Clientes");

function parseStatus(value?: string): CustomerStatus | "all" {
  return value === "active" || value === "inactive" ? value : "all";
}

export default async function CustomersPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const searchParams = await searchParamsPromise;
  const current = (await getCurrentCompany())!;
  const companyId = current.company.id;

  const q = searchParams?.q ?? "";
  const status = parseStatus(searchParams?.status);
  const page = Math.max(1, Number(searchParams?.page) || 1);

  const [stats, result] = await Promise.all([
    getCustomerStats(companyId),
    listCustomers({ companyId, search: q, status, page }),
  ]);

  const hasAnyCustomer = stats.total > 0;

  return (
    <div className="prime-module-page prime-module-page--clientes flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        title={moduleName(current.company.niche, "/app/clientes", "Clientes").label}
        description="Gerencie os clientes da sua empresa."
        actions={
          <>
            <Link
              href="/app/clientes/ranking"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Ranking
            </Link>
            <Link href="/app/clientes/aniversariantes" className={cn(buttonVariants({ variant: "outline" }))}>
              Aniversariantes
            </Link>
            <Link
              href="/app/clientes/sorteio"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Sortear cliente
            </Link>
            <Link href="/app/clientes/importar" className={cn(buttonVariants({ variant: "outline" }))}>
              Importar
            </Link>
            <Link href="/app/clientes/novo" className={cn(buttonVariants())}>
              + Novo cliente
            </Link>
          </>
        }
      />

      {!hasAnyCustomer ? (
        <EmptyState
          title="Você ainda não possui clientes."
          description="Cadastre o primeiro cliente para começar a usar o Prime Ges."
          actionLabel="Adicionar primeiro cliente"
          actionHref="/app/clientes/novo"
        />
      ) : (
        <>
          <CustomerStats stats={stats} />
          {/* os cartões são sempre da empresa inteira: com busca ou filtro na lista, isso precisa estar dito */}
          {(q || status !== "all") && result.total !== stats.total && (
            <p className="-mt-3 text-xs text-muted-foreground">Os cartões mostram o total da empresa. A lista abaixo mostra {result.total} de {stats.total} por causa da busca ou do filtro.</p>
          )}

          <ListToolbar>
            <CustomerSearch byPlate={usesVehicles(current.company)} />
            <CustomerFilters
              counts={{ all: stats.total, active: stats.active, inactive: Math.max(0, stats.total - stats.active) }}
            />
          </ListToolbar>

          {result.customers.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nenhum cliente encontrado com esses filtros.
            </p>
          ) : (
            <>
              <ListSummary page={result.page} pageSize={result.pageSize} total={result.total} />
              <CustomerTable customers={result.customers} />
              <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                basePath="/app/clientes"
                searchParams={{
                  q: searchParams?.q,
                  status: searchParams?.status,
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
