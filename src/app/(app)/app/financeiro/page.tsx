import { CircleDollarSign, Package, Scale, TrendingUp, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader } from "@/components/app/page-header";
import { moduleTitle } from "@/lib/companies/module-title";
import Link from "next/link";
import { getCurrentCompany } from "@/lib/companies/queries";
import { cap, nouns, ownModuleLabel, productGender } from "@/config/niche-labels";
import { can } from "@/lib/permissions/matrix";
import { NoAccess } from "@/components/app/no-access";
import { getFinanceWorkspace, RECEIVABLES_LIMIT } from "@/lib/finance/queries";
import { filterDebts, groupByCustomer } from "@/lib/finance/collections";
import { CustomerDebts } from "@/components/app/customer-debts";
import { getMessageTemplates } from "@/lib/messages/queries";
import { resolveReportRange } from "@/lib/reports/period";
import { parseComposition, ReportEntries } from "@/components/app/report-entries";
import {
  AccountsPayablePaymentForm,
  CostCenterForm,
  FinancialCategoryForm,
  FinancialEntryForm,
  SalePaymentForm,
} from "@/components/app/finance-action-forms";
import { cn } from "@/lib/utils";
import { cancelFinancialEntryAction } from "@/lib/finance/actions";
import { ConfirmActionForm } from "@/components/app/confirm-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";

export const generateMetadata = () => moduleTitle("/app/financeiro", "Financeiro");

const money = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dateOnly = (value: string | null) =>
  value ? value.slice(0, 10).split("-").reverse().join("/") : "—";

const paymentLabels: Record<string, string> = {
  cash: "Dinheiro",
  pix: "Pix",
  debit: "Débito",
  credit: "Crédito",
  other: "Outro",
};

const directionLabels = {
  income: "Receita",
  expense: "Despesa",
};

type SearchParams = Record<string, string | string[] | undefined>;

function Kpi({ label, value, detail, icon = CircleDollarSign }: { label: string; value: string; detail?: string; icon?: LucideIcon }) {
  return (
    <MetricCard label={label} value={value} detail={detail} icon={icon} />
  );
}

/** Situação da conta a pagar em português (o banco guarda o código em inglês). Código desconhecido aparece como está. */
const PAYABLE_STATUS_LABELS: Record<string, string> = {
  open: "Em aberto",
  partial: "Pago parcialmente",
  paid: "Pago",
  cancelled: "Cancelado",
};

function NavTabs({ current }: { current: string }) {
  const tabs = [
    ["visao", "Visão geral"],
    ["pagar", "Contas a pagar"],
    ["receber", "Contas a receber"],
    ["lancamentos", "Receitas e despesas"],
    ["estrutura", "Categorias e centros"],
  ];

  return (
    <nav aria-label="Seções do financeiro" className="flex flex-wrap gap-2">
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          aria-current={current === key ? "page" : undefined}
          href={key === "visao" ? "/app/financeiro" : "/app/financeiro?view=" + key}
          className={cn(
            buttonVariants({ variant: current === key ? "default" : "outline", size: "sm" })
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

function PageShell({
  current,
  niche,
  children,
}: {
  current: string;
  niche?: string | null;
  children: React.ReactNode;
}) {
  const w = nouns(niche);
  return (
    <div className="prime-module-page prime-module-page--financeiro flex flex-col gap-6 px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Financeiro"
        title={ownModuleLabel(niche, "/app/financeiro") ?? "Visão financeira da empresa"}
        description={`Caixa, contas, resultado e lançamentos conectados ${w.g === "o" ? "aos" : "às"} ${w.sales} e compras reais.`}
        className="sm:flex-col sm:items-start xl:flex-row xl:items-end"
        actions={<NavTabs current={current} />}
      />
      {children}
    </div>
  );
}

export default async function FinancePage({
  searchParams: searchParamsPromise,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const searchParams = await searchParamsPromise;
  const current = (await getCurrentCompany())!;
  if (!can(current.role, "finance.view")) return <NoAccess area="o Financeiro" />;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const view = first(searchParams?.view) ?? "visao";
  const word = nouns(current.company.niche);

  // detalhe de um número dos Relatórios: só a lista daquele período
  const composition = parseComposition(first(searchParams?.composicao));
  if (view === "lancamentos" && composition) {
    const range = resolveReportRange("custom", first(searchParams?.de), first(searchParams?.ate));
    if (!range.invalid && searchParams?.de && searchParams?.ate) {
      return (
        <PageShell current="lancamentos" niche={current.company.niche}>
          <ReportEntries companyId={current.company.id} composition={composition} fromDate={range.fromDate} toDate={range.toDate} />
        </PageShell>
      );
    }
  }

  const workspace = await getFinanceWorkspace(current.company.id);
  const { dashboard, payables, receivables, entries, categories, costCenters } = workspace;
  const canOperate = current.role === "owner" || current.role === "admin";

  if (view === "pagar") {
    return (
      <PageShell current="pagar" niche={current.company.niche}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi label="Em aberto" value={money(dashboard.accountsPayable)} />
          <Kpi label="Vencidas" value={String(dashboard.overduePayableCount)} detail="contas vencidas" />
          <Kpi label="Itens" value={String(payables.length)} />
        </div>

        {!canOperate && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            Visualização liberada. Somente owner/admin podem registrar pagamentos.
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-border bg-card/40">
          <Table className="w-full min-w-[900px] text-sm">
            <TableHeader className="bg-secondary/60 text-[11px] uppercase tracking-wider">
              <TableRow className="border-b text-left text-muted-foreground">
                <TableHead className="p-3">Descrição</TableHead>
                <TableHead className="p-3">Fornecedor</TableHead>
                <TableHead className="p-3">Vencimento</TableHead>
                <TableHead className="p-3 text-right">Total</TableHead>
                <TableHead className="p-3 text-right">Saldo</TableHead>
                <TableHead className="p-3">Pagamento</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payables.map((payable) => {
                const balance = Math.max(0, Number(payable.amount) - Number(payable.paid_amount));
                return (
                  <TableRow key={payable.id} className="border-b align-top last:border-0 hover:bg-muted/30">
                    <TableCell className="p-3">
                      <div className="font-medium">{payable.description}</div>
                      <div className="text-xs text-muted-foreground">{PAYABLE_STATUS_LABELS[payable.status] ?? payable.status}</div>
                    </TableCell>
                    <TableCell className="p-3">{(payable as typeof payable & { suppliers?: { name: string } | null }).suppliers?.name ?? "—"}</TableCell>
                    <TableCell className="p-3">{dateOnly(payable.due_date)}</TableCell>
                    <TableCell className="p-3 text-right">{money(Number(payable.amount))}</TableCell>
                    <TableCell className="p-3 text-right font-semibold">{money(balance)}</TableCell>
                    <TableCell className="p-3">
                      {canOperate ? (
                        <AccountsPayablePaymentForm payableId={payable.id} balance={balance} />
                      ) : (
                        <span className="text-xs text-muted-foreground">Somente leitura</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {!payables.length && <div className="p-10 text-center text-sm text-muted-foreground">Nenhuma conta a pagar em aberto.</div>}
          {payables.length >= 100 && <p className="border-t p-3 text-xs text-muted-foreground">Mostrando as 100 contas com vencimento mais próximo; o total em aberto acima considera todas.</p>}
        </div>
      </PageShell>
    );
  }

  if (view === "receber") {
    const query = (first(searchParams?.busca) ?? "").slice(0, 80);
    const debts = groupByCustomer(receivables, `${cap(word.sale)} sem cliente`);
    const shown = filterDebts(debts, query);
    const listed = receivables.reduce((sum, row) => sum + row.outstanding_amount, 0);
    const templates = await getMessageTemplates(current.company.id);
    return (
      <PageShell current="receber" niche={current.company.niche}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Kpi label="A receber" value={money(dashboard.accountsReceivable)} />
          <Kpi label="Vencidas" value={String(dashboard.overdueReceivableCount)} detail={`${word.sales} pendentes`} />
          <Kpi label="Clientes devendo" value={String(debts.filter((debt) => debt.customerId).length)} detail={`${receivables.length} ${receivables.length === 1 ? word.sale : word.sales} em aberto`} />
        </div>

        {!canOperate && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            Visualização liberada. Somente owner/admin podem registrar recebimentos.
          </div>
        )}

        {debts.length ? (
          <form role="search" action="/app/financeiro" className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="view" value="receber" />
            <input
              key={query}
              type="search"
              name="busca"
              defaultValue={query}
              aria-label="Buscar cliente por nome ou telefone"
              placeholder="Buscar cliente por nome ou telefone"
              className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm sm:max-w-sm"
            />
            <button type="submit" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>Buscar</button>
            {query ? <Link href="/app/financeiro?view=receber" className="text-sm text-primary hover:underline">Limpar</Link> : null}
            {canOperate ? <Link href="/app/configuracoes/mensagens" className="text-sm text-primary hover:underline sm:ml-auto">Editar a mensagem de cobrança</Link> : null}
          </form>
        ) : null}

        {shown.length ? (
          <CustomerDebts debts={shown} companyName={current.company.name} canOperate={canOperate} template={templates.charge} sale={word.sale} sales={word.sales} />
        ) : (
          <div className="rounded-xl border border-border bg-card/40 p-10 text-center text-sm text-muted-foreground">
            {query ? "Nenhum cliente com valor em aberto para essa busca." : "Nenhum recebível pendente."}
          </div>
        )}
        {listed < dashboard.accountsReceivable - 0.005 && (
          <p className="text-xs text-muted-foreground">Mostrando {word.g === "o" ? "os" : "as"} {RECEIVABLES_LIMIT} {word.sales} pendentes mais antig{word.g}s; o total a receber acima considera todas.</p>
        )}
      </PageShell>
    );
  }

  if (view === "lancamentos") {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    return (
      <PageShell current="lancamentos" niche={current.company.niche}>
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-xl border border-border bg-card/40 p-5">
            <h2 className="text-base font-semibold">Novo lançamento</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use para receitas/despesas que não passam por {word.sales} ou compras.
            </p>
            {canOperate ? (
              <FinancialEntryForm categories={categories} costCenters={costCenters} />
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">Somente owner/admin podem registrar lançamentos.</p>
            )}
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card/40">
            <div className="border-b p-4"><h2 className="font-semibold">Últimos lançamentos</h2></div>
            <Table className="w-full text-sm">
              <TableHeader className="bg-secondary/60 text-[11px] uppercase tracking-wider"><TableRow className="border-b text-left text-muted-foreground"><TableHead className="p-3">Data</TableHead><TableHead className="p-3">Descrição</TableHead><TableHead className="p-3">Tipo</TableHead><TableHead className="p-3 text-right">Valor</TableHead>{canOperate && <TableHead className="p-3"><span className="sr-only">Ações</span></TableHead>}</TableRow></TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry.id} className="border-b last:border-0">
                    <TableCell className="p-3">{dateOnly(entry.occurred_on)}</TableCell>
                    <TableCell className="p-3"><div className="min-w-[10rem] max-w-md [overflow-wrap:anywhere]">{entry.description}</div><div className="text-xs text-muted-foreground">{entry.category_id ? categoryNames.get(entry.category_id) ?? "Categorizado" : "Sem categoria"}</div></TableCell>
                    <TableCell className="p-3">{directionLabels[entry.direction]}</TableCell>
                    <TableCell className={cn("p-3 text-right font-semibold", entry.direction === "income" ? "text-emerald-700 dark:text-emerald-500" : "text-rose-600 dark:text-rose-500")}>
                      {entry.direction === "expense" ? "−" : "+"}{money(Number(entry.amount))}
                    </TableCell>
                    {canOperate && (
                      <TableCell className="p-3 text-right">
                        {entry.source_type === null ? (
                          <ConfirmActionForm
                            label="Estornar"
                            title="Estornar este lançamento?"
                            description={
                              entry.method === "cash"
                                ? "O lançamento sai do resultado e o valor volta ao caixa aberto (é preciso ter o caixa aberto)."
                                : "O lançamento sai do resultado do período. Esta ação não pode ser desfeita."
                            }
                            confirmLabel="Estornar"
                            destructive
                            action={async () => {
                              "use server";
                              return await cancelFinancialEntryAction(entry.id);
                            }}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground" title={`Estorne ${word.g === "o" ? "no" : "na"} ${word.sale}, compra ou folha de origem`}>Origem</span>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {entries.length >= 20 && <p className="border-t p-3 text-xs text-muted-foreground">Mostrando os 20 lançamentos mais recentes.</p>}
          </div>
        </div>
      </PageShell>
    );
  }

  if (view === "estrutura") {
    return (
      <PageShell current="estrutura" niche={current.company.niche}>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-card/40 p-5">
            <h2 className="text-base font-semibold">Categorias financeiras</h2>
            <div className="mt-4 grid gap-2">
              {categories.map((category) => (
                <div key={category.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <span>{category.name}</span>
                  <span className="text-xs text-muted-foreground">{category.kind === "income" ? "Receita" : "Despesa"}</span>
                </div>
              ))}
            </div>
            {canOperate && <FinancialCategoryForm />}
          </div>

          <div className="rounded-xl border border-border bg-card/40 p-5">
            <h2 className="text-base font-semibold">Centros de custo</h2>
            <div className="mt-4 grid gap-2">
              {costCenters.map((center) => (
                <div key={center.id} className="rounded-lg border px-3 py-2 text-sm">{center.name}</div>
              ))}
            </div>
            {canOperate && <CostCenterForm />}
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell current="visao" niche={current.company.niche}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Faturamento" value={money(dashboard.revenue)} detail={`${word.sales} concluíd${word.g}s no mês`} icon={CircleDollarSign} />
        <Kpi label={`Custo d${productGender(current.company.niche).art}s ${word.products}`} value={money(dashboard.costOfGoods)} detail={`CMV estimado pel${word.g}s ${word.sales}`} icon={Package} />
        <Kpi label="Resultado" value={money(dashboard.netResult)} detail="inclui outras receitas, após despesas" icon={TrendingUp} />
        <Kpi icon={Wallet} label="Caixa do período" value={money(dashboard.cashNet)} detail={money(dashboard.cashIn) + " entrada • " + money(dashboard.cashOut) + " saída"} />
        <Kpi label="Saldo financeiro" value={money(dashboard.accountsReceivable - dashboard.accountsPayable)} detail="a receber − a pagar" icon={Scale} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-border bg-card/40 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">DRE simplificada</h2>
              <p className="text-sm text-muted-foreground">Período atual, usando {word.sales} e lançamentos reais.</p>
            </div>
            <span className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">Mês atual</span>
          </div>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg bg-muted/40 p-4"><dt className="text-xs text-muted-foreground">Receita</dt><dd className="mt-1 text-lg font-semibold">{money(dashboard.revenue)}</dd></div>
            <div className="rounded-lg bg-muted/40 p-4"><dt className="text-xs text-muted-foreground">Custos</dt><dd className="mt-1 text-lg font-semibold">{money(dashboard.costOfGoods)}</dd></div>
            <div className="rounded-lg bg-muted/40 p-4"><dt className="text-xs text-muted-foreground">Outras receitas</dt><dd className="mt-1 text-lg font-semibold">{money(dashboard.otherIncome)}</dd></div>
            <div className="rounded-lg bg-muted/40 p-4"><dt className="text-xs text-muted-foreground">Despesas operacionais</dt><dd className="mt-1 text-lg font-semibold">{money(dashboard.operatingExpenses)}</dd></div>
          </dl>
          <div className="mt-5 flex items-center justify-between border-t pt-4">
            <span className="text-sm text-muted-foreground">Resultado do mês</span>
            <span className="text-2xl font-semibold">{money(dashboard.netResult)}</span>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card/40 p-5">
          <h2 className="font-semibold">Obrigações</h2>
          <div className="mt-4 grid gap-3">
            <Link href="/app/financeiro?view=pagar" className="rounded-lg border p-4 transition hover:-translate-y-0.5 hover:bg-muted/30">
              <div className="flex items-center justify-between"><span className="text-sm">Contas a pagar</span><span className="font-semibold">{money(dashboard.accountsPayable)}</span></div>
              <p className="mt-1 text-xs text-muted-foreground">{dashboard.overduePayableCount} vencidas</p>
            </Link>
            <Link href="/app/financeiro?view=receber" className="rounded-lg border p-4 transition hover:-translate-y-0.5 hover:bg-muted/30">
              <div className="flex items-center justify-between"><span className="text-sm">Contas a receber</span><span className="font-semibold">{money(dashboard.accountsReceivable)}</span></div>
              <p className="mt-1 text-xs text-muted-foreground">{dashboard.overdueReceivableCount} pendências vencidas</p>
            </Link>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card/40">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div><h2 className="font-semibold">Últimos movimentos financeiros</h2><p className="text-sm text-muted-foreground">Recebimentos d{word.g}s {word.sales} e lançamentos registrados.</p></div>
          <Link href="/app/financeiro?view=lancamentos" className="text-sm font-medium text-primary hover:underline">Ver lançamentos</Link>
        </div>
        <div className="overflow-x-auto">
          <Table className="w-full min-w-[680px] text-sm">
            <TableHeader className="bg-secondary/60 text-[11px] uppercase tracking-wider"><TableRow className="border-b text-left text-muted-foreground"><TableHead className="p-3">Data</TableHead><TableHead className="p-3">Descrição</TableHead><TableHead className="p-3">Forma</TableHead><TableHead className="p-3 text-right">Valor</TableHead></TableRow></TableHeader>
            <TableBody>
              {entries.slice(0, 8).map((entry) => (
                <TableRow key={entry.id} className="border-b last:border-0 hover:bg-muted/30">
                  <TableCell className="p-3">{dateOnly(entry.occurred_on)}</TableCell>
                  <TableCell className="p-3"><div className="min-w-[10rem] max-w-md [overflow-wrap:anywhere]">{entry.description}</div></TableCell>
                  <TableCell className="p-3">{entry.method ? paymentLabels[entry.method] ?? entry.method : "—"}</TableCell>
                  <TableCell className={cn("p-3 text-right font-semibold", entry.direction === "income" ? "text-emerald-700 dark:text-emerald-500" : "text-rose-600 dark:text-rose-500")}>
                    {entry.direction === "expense" ? "−" : "+"}{money(Number(entry.amount))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!entries.length && <div className="p-10 text-center text-sm text-muted-foreground">Ainda não há movimentos financeiros. Conclua um{word.g === "a" ? "a" : ""} {word.sale} pag{word.g} ou registre uma despesa.</div>}
        </div>
      </section>
    </PageShell>
  );
}
