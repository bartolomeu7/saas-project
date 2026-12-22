import { Receipt, DollarSign, Ticket, CheckCircle2, XCircle } from "lucide-react";
import { StatCard } from "@/components/app/stat-card";
import type { SaleStats as SaleStatsData } from "@/lib/sales/queries";
import { saleStatusLabel } from "@/types/sale";

function formatMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function SaleStats({ stats, totalLabel = "Vendas no período", masculine = false }: { stats: SaleStatsData; totalLabel?: string; masculine?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
      <StatCard label={totalLabel} value={stats.totalInPeriod} icon={Receipt} />
      <StatCard label="Faturamento" value={formatMoney(stats.revenue)} icon={DollarSign} />
      <StatCard
        label="Ticket médio"
        value={stats.averageTicket === null ? "—" : formatMoney(stats.averageTicket)}
        icon={Ticket}
      />
      <StatCard label={`${saleStatusLabel("completed", masculine)}s`} value={stats.completedCount} icon={CheckCircle2} />
      <StatCard label={`${saleStatusLabel("cancelled", masculine)}s`} value={stats.cancelledCount} icon={XCircle} />
    </div>
  );
}
