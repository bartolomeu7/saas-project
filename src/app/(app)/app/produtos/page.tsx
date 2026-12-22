import { moduleTitle } from "@/lib/companies/module-title";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getProductStats, listProducts } from "@/lib/products/queries";
import { listActiveCategories } from "@/lib/product-categories/queries";
import { getProductSegmentHints } from "@/config/product-segments";
import { ProductSearch } from "@/components/app/product-search";
import { ProductFilters } from "@/components/app/product-filters";
import { ProductStats } from "@/components/app/product-stats";
import { ProductTable } from "@/components/app/product-table";
import { EmptyState } from "@/components/app/empty-state";
import { ListSummary, ListToolbar } from "@/components/app/list-toolbar";
import { Pagination } from "@/components/app/pagination";
import type { ProductStatus, StockLevel } from "@/types/product";
import { cap, moduleName, nouns } from "@/config/niche-labels";

export const generateMetadata = () => moduleTitle("/app/produtos", "Produtos");

function parseStatus(value?: string): ProductStatus | "all" {
  return value === "active" || value === "inactive" ? value : "all";
}

function parseStockLevel(value?: string): StockLevel | "all" {
  return value === "normal" || value === "low" || value === "out" ? value : "all";
}

function parseSort(value?: string): "name" | "price" | "stock" | "created_at" {
  return value === "price" || value === "stock" || value === "created_at" ? value : "name";
}

export default async function ProductsPage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    stock?: string;
    category?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const searchParams = await searchParamsPromise;
  const current = (await getCurrentCompany())!;
  const companyId = current.company.id;
  const hints = getProductSegmentHints(current.company.business_type);

  const q = searchParams?.q ?? "";
  const status = parseStatus(searchParams?.status);
  const stockLevel = parseStockLevel(searchParams?.stock);
  const categoryId = searchParams?.category && searchParams.category !== "all" ? searchParams.category : undefined;
  const sortBy = parseSort(searchParams?.sort);
  const page = Math.max(1, Number(searchParams?.page) || 1);

  const [stats, categories, result] = await Promise.all([
    getProductStats(companyId),
    listActiveCategories(companyId),
    listProducts({
      companyId,
      search: q,
      status,
      stockLevel,
      categoryId,
      sortBy,
      page,
    }),
  ]);

  const hasAnyProduct = stats.total > 0;
  const word = nouns(current.company.niche);

  return (
    <div className="prime-module-page prime-module-page--produtos flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        title={moduleName(current.company.niche, "/app/produtos", hints.productsLabel).label}
        description={`Cadastre e organize ${word.product === "produto" ? "os produtos da sua empresa" : `os ${word.products} da sua obra`}.`}
        actions={
          <>
            <Link
              href="/app/produtos/categorias"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              Categorias
            </Link>
            <Link href="/app/produtos/novo" className={cn(buttonVariants())}>
              + Novo {word.product}
            </Link>
          </>
        }
      />

      {!hasAnyProduct ? (
        <EmptyState
          title="Você ainda não possui produtos."
          description="Cadastre seu primeiro produto para começar a organizar sua operação."
          actionLabel="Adicionar produto"
          actionHref="/app/produtos/novo"
        />
      ) : (
        <>
          <ProductStats stats={stats} />
          {/* os cartões são sempre da empresa inteira: com busca ou filtro na lista, isso precisa estar dito */}
          {(q || status !== "all" || stockLevel !== "all" || categoryId) && result.total !== stats.total && (
            <p className="-mt-3 text-xs text-muted-foreground">Os cartões mostram o total da empresa. A lista abaixo mostra {result.total} de {stats.total} por causa da busca ou do filtro.</p>
          )}

          <ListToolbar className="sm:flex-col sm:items-stretch">
            <ProductSearch />
            <ProductFilters categories={categories} />
          </ListToolbar>

          {result.products.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nenhum {word.product} encontrado com esses filtros.
            </p>
          ) : (
            <>
              <ListSummary page={result.page} pageSize={result.pageSize} total={result.total} itemLabel={word.product} itemLabelPlural={word.products} />
              <ProductTable products={result.products} />
              <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                basePath="/app/produtos"
                itemLabel={word.product}
                itemLabelPlural={word.products}
                searchParams={{
                  q: searchParams?.q,
                  status: searchParams?.status,
                  stock: searchParams?.stock,
                  category: searchParams?.category,
                  sort: searchParams?.sort,
                }}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
