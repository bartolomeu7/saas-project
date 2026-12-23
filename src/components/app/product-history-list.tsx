import type { LucideIcon } from "lucide-react";
import { PackagePlus, Pencil, PackageCheck, PackageX, ArrowRightLeft, History } from "lucide-react";
import type { AuditLog } from "@/types/audit";
import { EmptyState } from "@/components/app/empty-state";
import { formatQuantity } from "@/lib/products/stock-labels";
import { cap } from "@/config/niche-labels";

const ACTION_META = (noun: string, f: boolean): Record<string, { label: string; icon: LucideIcon }> => ({
  "product.created": { label: `${cap(noun)} ${f ? "cadastrada" : "cadastrado"}`, icon: PackagePlus },
  "product.updated": { label: "Dados atualizados", icon: Pencil },
  "product.activated": { label: `${cap(noun)} ${f ? "reativada" : "reativado"}`, icon: PackageCheck },
  "product.deactivated": { label: `${cap(noun)} ${f ? "desativada" : "desativado"}`, icon: PackageX },
  "product.stock_adjusted": { label: "Estoque ajustado", icon: ArrowRightLeft },
  // O banco grava este ajuste como "product_stock_adjusted" (com sublinhado).
  product_stock_adjusted: { label: "Estoque ajustado", icon: ArrowRightLeft },
});

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function describeMetadata(log: AuditLog): string | null {
  if (log.action === "product.stock_adjusted" || log.action === "product_stock_adjusted") {
    const { previousStock, newStock, reason } = log.metadata as {
      previousStock?: number;
      newStock?: number;
      reason?: string;
    };
    if (previousStock !== undefined && newStock !== undefined) {
      return `${formatQuantity(previousStock)} → ${formatQuantity(newStock)}${reason ? ` · ${reason}` : ""}`;
    }
  }
  return null;
}

export function ProductHistoryList({ logs, noun = "produto", feminine = false }: { logs: AuditLog[]; noun?: string; feminine?: boolean }) {
  const meta = ACTION_META(noun, feminine);
  if (logs.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="Nenhuma atividade registrada ainda."
        description={`Cadastro, edições e ajustes de estoque ${feminine ? "desta" : "deste"} ${noun} vão aparecer aqui.`}
      />
    );
  }

  return (
    <ol className="flex flex-col gap-5">
      {logs.map((log) => {
        const m = meta[log.action] ?? { label: log.action, icon: History };
        const Icon = m.icon;
        const detail = describeMetadata(log);

        return (
          <li key={log.id} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <Icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">{m.label}</p>
              {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
              <p className="text-xs text-muted-foreground">
                {dateTimeFormatter.format(new Date(log.created_at))}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
