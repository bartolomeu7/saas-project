import { LiveRefresh } from "@/components/admin/dashboard/dashboard-client";
import { MetricsView } from "@/components/admin/metrics-view";
import { siteConfig } from "@/config/site";
import { requirePlatformAdmin } from "@/lib/admin/queries";
import { formatDateTime } from "@/lib/format";
import { getPlatformMetrics, PERIODS } from "@/lib/metrics/queries";

export const metadata = { title: "Métricas" };

/** Tráfego do próprio site: quem está agora, quantos visitaram e de onde vieram. */
export default async function AdminMetricsPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  await requirePlatformAdmin();
  const { periodo } = await searchParams;
  const period = PERIODS.find((item) => item.id === periodo)?.id ?? "hoje";
  const metrics = await getPlatformMetrics(period);

  return (
    <div className="flex flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Métricas</h1>
          <p className="text-sm text-muted-foreground">
            Visitas às páginas públicas do site. {metrics.since ? `Contando desde ${formatDateTime(metrics.since)}.` : "Nenhuma visita registrada ainda."} Atualizado em{" "}
            {formatDateTime(metrics.generated_at)}.
          </p>
        </div>
        <LiveRefresh />
      </div>
      <MetricsView metrics={metrics} period={period} siteUrl={siteConfig.url} />
    </div>
  );
}
