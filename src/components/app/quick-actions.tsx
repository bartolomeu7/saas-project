import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { UserPlus, Package, ShoppingCart, Wrench, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { getSaleSegmentHints } from "@/config/sale-segments";
import { nicheTexts, nouns, productGender } from "@/config/niche-labels";
import { sortByShortcuts } from "@/config/niches";
import type { BusinessType } from "@/types/company";

interface QuickAction {
  label: string;
  href: string;
  icon: LucideIcon;
  enabled: boolean;
}

/**
 * Atalhos de criação, todos habilitados (o módulo de Orçamentos existe e
 * /app/orcamentos/novo é o fluxo real). O rótulo de vendas se adapta por
 * segmento (ex: "Novo atendimento" para lava-rápido/estética).
 */
function buildActions(businessType: BusinessType, niche?: string | null): QuickAction[] {
  const saleLabel = getSaleSegmentHints(businessType, niche).newSaleLabel;
  return [
    { label: "Novo cliente", href: "/app/clientes/novo", icon: UserPlus, enabled: true },
    { label: `${productGender(niche).newP} ${nouns(niche).product}`, href: "/app/produtos/novo", icon: Package, enabled: true },
    { label: saleLabel, href: "/app/vendas/nova", icon: ShoppingCart, enabled: true },
    { label: "Novo serviço", href: "/app/servicos/novo", icon: Wrench, enabled: true },
    { label: nicheTexts(niche).newQuoteLabel ?? "Novo orçamento", href: "/app/orcamentos/novo", icon: FileText, enabled: true },
  ];
}

function QuickActionButton({ action }: { action: QuickAction }) {
  const Icon = action.icon;
  const content = (
    <>
      <Icon className="h-4 w-4" strokeWidth={1.75} />
      {action.label}
      {!action.enabled && (
        <span className="ml-auto rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
          Em breve
        </span>
      )}
    </>
  );

  const className = cn(
    "flex flex-1 min-w-[150px] items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors",
    action.enabled
      ? "border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary"
      : "cursor-not-allowed border-border/60 bg-card/40 text-muted-foreground/90"
  );

  if (!action.enabled) {
    return (
      <span aria-disabled="true" title="Em breve" className={className}>
        {content}
      </span>
    );
  }

  return (
    <Link href={action.href} className={className}>
      {content}
    </Link>
  );
}

export function QuickActions({ businessType, niche, order = [], disabled = [] }: { businessType: BusinessType; niche?: string | null; order?: string[]; disabled?: string[] }) {
  // Ordem do ramo da empresa; o módulo é o trecho depois de /app/.
  const moduleOf = (action: QuickAction) => action.href.split("/")[2] ?? "";
  const actions = sortByShortcuts(buildActions(businessType, niche).filter((action) => !disabled.includes(moduleOf(action))), moduleOf, order);
  return (
    <div className="flex flex-wrap gap-3">
      {actions.map((action) => (
        <QuickActionButton key={action.label} action={action} />
      ))}
    </div>
  );
}
