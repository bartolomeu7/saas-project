import "server-only";

import { createSessionClient } from "@/lib/supabase/server";
import { required } from "@/lib/supabase/required";

export const PERIODS = [
  { id: "hoje", label: "Hoje", total: "today" },
  { id: "semana", label: "Esta semana", total: "week" },
  { id: "mes", label: "Este mês", total: "month" },
  { id: "ano", label: "Este ano", total: "year" },
] as const;

export type MetricsPeriod = (typeof PERIODS)[number]["id"];

export interface Counted {
  label: string;
  value: number;
}

export interface PlatformMetrics {
  online_site: number;
  online_app: number;
  online_pages: Counted[];
  totals: Record<(typeof PERIODS)[number]["total"], { visitors: number; views: number }>;
  series: { label: string; visitors: number; views: number }[];
  sources: Counted[];
  pages: Counted[];
  devices: Counted[];
  countries: Counted[];
  since: string | null;
  generated_at: string;
}

/** Números do site. O banco só responde para administrador da plataforma. */
export async function getPlatformMetrics(period: MetricsPeriod): Promise<PlatformMetrics> {
  const supabase = await createSessionClient();
  return required(await supabase.rpc("get_platform_metrics", { p_period: period }), "métricas do site") as unknown as PlatformMetrics;
}
