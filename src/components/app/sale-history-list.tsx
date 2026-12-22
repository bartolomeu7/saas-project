import type { LucideIcon } from "lucide-react";
import {
  ShoppingCart,
  Pencil,
  CheckCircle2,
  XCircle,
  Wallet,
  ArrowRightLeft,
  History,
  Gift,
} from "lucide-react";
import type { AuditLog } from "@/types/audit";
import { EmptyState } from "@/components/app/empty-state";
import { formatQuantity } from "@/lib/products/stock-labels";

const ACTION_META: Record<string, { label: string; icon: LucideIcon }> = {
  "sale.created": { label: "Venda criada", icon: ShoppingCart },
  "sale.updated": { label: "Venda atualizada", icon: Pencil },
  "sale.completed": { label: "Venda concluída", icon: CheckCircle2 },
  "sale.cancelled": { label: "Venda cancelada", icon: XCircle },
  "sale.courtesy": { label: "Cortesia (sem cobrança)", icon: Gift },
  "sale.payment_added": { label: "Pagamento registrado", icon: Wallet },
  "sale.payment_removed": { label: "Pagamento removido", icon: Wallet },
  "sale.stock_adjusted": { label: "Estoque ajustado", icon: ArrowRightLeft },
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Dinheiro",
  pix: "PIX",
  debit: "Débito",
  credit: "Crédito",
  other: "Outro",
};

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function describeMetadata(log: AuditLog): string | null {
  const metadata = log.metadata as Record<string, unknown>;

  if (log.action === "sale.courtesy") {
    return String(metadata.reason ?? "") || null;
  }
  if (log.action === "sale.stock_adjusted" && "stock_before" in metadata) {
    return `${formatQuantity(Number(metadata.stock_before))} → ${formatQuantity(Number(metadata.stock_after))}`;
  }
  if ((log.action === "sale.payment_added" || log.action === "sale.payment_removed") && "amount" in metadata) {
    const method = String(metadata.method ?? "");
    const amount = Number(metadata.amount);
    const money = Number.isFinite(amount)
      ? amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
      : `R$ ${metadata.amount}`;
    return `${PAYMENT_METHOD_LABELS[method] ?? method} · ${money}`;
  }
  if (log.action === "sale.cancelled" && metadata.reason) {
    return String(metadata.reason);
  }
  if (log.action === "sale.updated" && metadata.itemAdded) {
    return `Item adicionado: ${metadata.itemAdded}`;
  }
  if (log.action === "sale.updated" && metadata.itemUpdated) {
    return "Item alterado";
  }
  if (log.action === "sale.updated" && metadata.itemRemoved) {
    return "Item removido";
  }
  return null;
}

/** Palavra do ramo: "Pedido criado", "Atendimento concluído", "Venda cancelada". */
function saleLabel(action: string, noun: string, masculine: boolean): string | null {
  const ending = { "sale.created": "criad", "sale.updated": "atualizad", "sale.completed": "concluíd", "sale.cancelled": "cancelad" }[action];
  return ending ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${ending}${masculine ? "o" : "a"}` : null;
}

export function SaleHistoryList({ logs, noun = "venda", masculine = false }: { logs: AuditLog[]; noun?: string; masculine?: boolean }) {
  if (logs.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="Nenhuma atividade registrada ainda."
        description={`Criação, edições, conclusão e pagamentos ${masculine ? "deste" : "desta"} ${noun} vão aparecer aqui.`}
      />
    );
  }

  return (
    <ol className="flex flex-col gap-5">
      {logs.map((log) => {
        const base = ACTION_META[log.action] ?? { label: log.action, icon: History };
        const meta = { ...base, label: saleLabel(log.action, noun, masculine) ?? base.label };
        const Icon = meta.icon;
        const detail = describeMetadata(log);

        return (
          <li key={log.id} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
              <Icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">{meta.label}</p>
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
