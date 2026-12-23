import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ShoppingCart, Wrench, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCustomerById, listCustomerVehicles } from "@/lib/customers/queries";
import { CustomerVehicles } from "@/components/app/customer-vehicles";
import { hiddenCustomerTabs, usesVehicles } from "@/config/niches";
import {
  getCustomerSalesStats,
  getCustomerTopProducts,
  listSalesByCustomer,
} from "@/lib/sales/queries";
import { getCustomerRevenueRank } from "@/lib/customers/ranking";
import { classifyCustomer } from "@/lib/customers/classification";
import { listAuditLogsForEntity } from "@/lib/audit/queries";
import { listCustomerDocuments } from "@/lib/customer-documents/queries";
import { SaleTable } from "@/components/app/sale-table";
import { getCurrentUser } from "@/lib/auth/session";
import { CustomerStatusBadge } from "@/components/app/customer-status-badge";
import { DeactivateCustomerButton } from "@/components/app/deactivate-customer-button";
import { ReactivateCustomerButton } from "@/components/app/reactivate-customer-button";
import { CustomerProfileTabs } from "@/components/app/customer-profile-tabs";
import { CustomerSummaryTab } from "@/components/app/customer-summary-tab";
import { CustomerHistoryTab } from "@/components/app/customer-history-tab";
import { CustomerDocumentsTab } from "@/components/app/customer-documents-tab";
import { CustomerPackagesTab } from "@/components/app/customer-packages-tab";
import { CustomerAnamnesisTab } from "@/components/app/customer-anamnesis-tab";
import { getAnamnesisAccess, getAnamnesisTemplate, listAnamnesis } from "@/lib/anamnesis/queries";
import { isMinor } from "@/lib/anamnesis/model";
import { todayDateSaoPaulo } from "@/lib/timezone";
import { listCustomerPackages, listServicePackages } from "@/lib/packages/queries";
import { CustomerLoyaltyTab, CustomerLoyaltyTabSkeleton } from "@/components/app/customer-loyalty-tab";
import { EmptyState } from "@/components/app/empty-state";
import { formatDate } from "@/lib/format";
import { cap, customerWords, nouns, productGender } from "@/config/niche-labels";

export const metadata: Metadata = {
  title: "Cliente",
};

const VALID_TABS = [
  "resumo",
  "historico",
  "compras",
  "pacotes",
  "servicos",
  "financeiro",
  "documentos",
  "anamnese",
  "fidelidade",
  "observacoes",
] as const;
type TabKey = (typeof VALID_TABS)[number];

function parseTab(value?: string, hidden: string[] = []): TabKey {
  return (VALID_TABS as readonly string[]).includes(value ?? "") && !hidden.includes(value ?? "")
    ? (value as TabKey)
    : "resumo";
}

export default async function CustomerDetailPage({
  params: paramsPromise,
  searchParams: searchParamsPromise,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [params, searchParams] = await Promise.all([paramsPromise, searchParamsPromise]);
  const current = (await getCurrentCompany())!;
  const words = customerWords(current.company.niche);
  const word = nouns(current.company.niche);
  const gender = productGender(current.company.niche);

  // getCustomerById já filtra por company_id — se o cliente não existir OU
  // pertencer a outra empresa, retorna null. A RLS no banco garante o
  // mesmo isolamento mesmo que este filtro explícito fosse removido.
  const customer = await getCustomerById(current.company.id, params.id);

  if (!customer) {
    notFound();
  }

  const hiddenTabs = hiddenCustomerTabs(current.company.disabled_modules);
  const tab = parseTab(searchParams?.tab, hiddenTabs);

  const vehicles = usesVehicles(current.company) ? await listCustomerVehicles(current.company.id, customer.id) : null;

  // Só busca o histórico quando a aba está aberta — evita consulta
  // desnecessária nas outras abas.
  const auditLogs =
    tab === "historico"
      ? await listAuditLogsForEntity(current.company.id, "customer", customer.id)
      : [];

  const salesStats =
    tab === "resumo"
      ? await getCustomerSalesStats(current.company.id, customer.id)
      : { totalSpent: 0, purchaseCount: 0, averageTicket: null, lastPurchaseAt: null, estimatedMargin: 0 };

  // Só busca posição no ranking/produtos mais comprados quando a aba
  // Resumo está aberta e há pelo menos uma compra — evita consultas
  // desnecessárias nas outras abas ou para clientes sem vendas ainda.
  const revenueRank =
    tab === "resumo" && salesStats.purchaseCount > 0
      ? await getCustomerRevenueRank(current.company.id, customer.id)
      : { position: null, totalRanked: 0, isTopTier: false };

  const topProducts =
    tab === "resumo" && salesStats.purchaseCount > 0
      ? await getCustomerTopProducts(current.company.id, customer.id)
      : [];

  const classification =
    tab === "resumo"
      ? classifyCustomer({
          stats: salesStats,
          customerCreatedAt: customer.created_at,
          isTopTier: revenueRank.isTopTier,
        })
      : null;

  const customerSales =
    tab === "compras" ? await listSalesByCustomer(current.company.id, customer.id) : [];
  const currentUser = tab === "compras" ? await getCurrentUser() : null;

  const documents =
    tab === "documentos" ? await listCustomerDocuments(current.company.id, customer.id) : [];

  const [packageModels, customerPackages] =
    tab === "pacotes"
      ? await Promise.all([listServicePackages(current.company.id, true), listCustomerPackages(current.company.id, customer.id)])
      : [[], []];

  const anamnesis =
    tab === "anamnese"
      ? await Promise.all([getAnamnesisAccess(current.company.id), listAnamnesis(customer.id), getAnamnesisTemplate(current.company.id)])
      : null;

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div>
        <Link
          href="/app/clientes"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Voltar para Clientes
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {customer.name}
          </h1>
          <CustomerStatusBadge status={customer.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          Cadastrado em {formatDate(customer.created_at)} · Última movimentação em{" "}
          {formatDate(customer.updated_at)}
        </p>
      </div>

      <div className="flex gap-3">
        <Link
          href={`/app/clientes/${customer.id}/editar`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Editar
        </Link>
        {customer.status === "active" ? (
          <DeactivateCustomerButton
            customerId={customer.id}
            customerName={customer.name}
          />
        ) : (
          <ReactivateCustomerButton
            customerId={customer.id}
            customerName={customer.name}
          />
        )}
      </div>

      {vehicles ? <CustomerVehicles customerId={customer.id} vehicles={vehicles} /> : null}

      <div className="max-w-3xl">
        <CustomerProfileTabs customerId={customer.id} activeTab={tab} purchasesLabel={words.tab} hidden={hiddenTabs} />

        <div className="pt-6">
          {tab === "resumo" && classification && (
            <CustomerSummaryTab
              customer={customer}
              salesStats={salesStats}
              classification={classification}
              topProducts={topProducts}
              countLabel={words.count}
              lastLabel={words.last}
              emptyHint={`Esse indicador estará disponível quando houver ${word.sales} registrad${word.g}s.`}
              productsTitle={`${cap(word.products)} mais comprad${gender.art}s`}
              noProductHint={`Esse cliente ainda não comprou ${gender.noneP.toLowerCase()} ${word.product} (só serviços, ou nenhum item de ${word.product} registrado).`}
            />
          )}

          {tab === "historico" && <CustomerHistoryTab logs={auditLogs} />}

          {tab === "compras" &&
            (customerSales.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title={words.servicesNote ? `Ainda não há ${words.plural} para este cliente.` : "Nenhuma compra registrada ainda."}
                description={words.servicesNote ? `Os ${words.plural} feitos para este cliente aparecerão aqui.` : `${word.g === "o" ? "Os" : "As"} ${word.sales} feit${word.g}s para este cliente aparecerão aqui.`}
              />
            ) : (
              <SaleTable
                sales={customerSales}
                currentRole={current.role}
                currentUserId={currentUser?.id ?? null}
                masculine={nouns(current.company.niche).g === "o"}
              />
            ))}

          {anamnesis?.[0] && (
            <CustomerAnamnesisTab
              customerId={customer.id}
              access={anamnesis[0]}
              records={anamnesis[1]}
              questions={anamnesis[2].questions}
              stamp={anamnesis[2].stamp}
              minorByBirth={isMinor(customer.birth_date, todayDateSaoPaulo())}
            />
          )}

          {tab === "pacotes" && (
            <CustomerPackagesTab
              customerId={customer.id}
              customerActive={customer.status === "active"}
              models={packageModels}
              packages={customerPackages}
              canManage={current.role === "owner" || current.role === "admin"}
              saleWord={nouns(current.company.niche)}
            />
          )}

          {tab === "servicos" && (
            <EmptyState
              icon={Wrench}
              title={words.servicesNote ? "Serviços do cliente" : "Em breve"}
              description={words.servicesNote ?? "Serviços prestados a este cliente serão exibidos separadamente numa fase futura (Ordens de Serviço)."}
            />
          )}

          {tab === "financeiro" && (
            <EmptyState
              icon={Wallet}
              title="Financeiro do cliente — Em breve"
              description={`O resumo financeiro individual do cliente ainda não está disponível. Os recebimentos e pendências d${word.g}s ${word.sales} ficam em Financeiro › Contas a receber.`}
            />
          )}

          {tab === "documentos" && (
            <CustomerDocumentsTab customerId={customer.id} documents={documents} />
          )}

          {tab === "fidelidade" && (
            <Suspense fallback={<CustomerLoyaltyTabSkeleton />}>
              <CustomerLoyaltyTab
                companyId={current.company.id}
                customerId={customer.id}
                canConfigure={current.role === "owner" || current.role === "admin"}
              />
            </Suspense>
          )}

          {tab === "observacoes" && (
            <div className="rounded-lg border border-border bg-card p-6">
              {customer.notes ? (
                <p className="whitespace-pre-wrap text-sm text-foreground">
                  {customer.notes}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhuma observação registrada para este cliente.{" "}
                  <Link
                    href={`/app/clientes/${customer.id}/editar`}
                    className="underline underline-offset-4 hover:text-foreground"
                  >
                    Adicionar
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
