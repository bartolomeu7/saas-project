import { Calendar, CalendarClock, CalendarDays, CalendarRange, LogIn, Wifi } from "lucide-react";
import { BarChart, BreakdownBars } from "@/components/admin/admin-charts";
import { StatCard } from "@/components/admin/dashboard/dashboard-parts";
import { IntentLink } from "@/components/admin/intent-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PERIODS, type Counted, type MetricsPeriod, type PlatformMetrics } from "@/lib/metrics/queries";
import { cn } from "@/lib/utils";

const ICONS = { hoje: CalendarClock, semana: CalendarDays, mes: CalendarRange, ano: Calendar };
const DEVICES: Record<string, string> = { celular: "Celular", computador: "Computador", tablet: "Tablet" };
const SHARE = [
  ["Instagram (bio, stories)", "instagram"],
  ["WhatsApp", "whatsapp"],
  ["YouTube (descrição)", "youtube"],
  ["Facebook", "facebook"],
  ["TikTok", "tiktok"],
] as const;

const number = new Intl.NumberFormat("pt-BR");
const regions = new Intl.DisplayNames(["pt-BR"], { type: "region" });

const plural = (value: number, one: string, many: string) => `${number.format(value)} ${value === 1 ? one : many}`;

/** Valor e porcentagem em relação ao total da lista. */
function shares(items: Counted[], name: (label: string) => string = (label) => label) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return items.map((item) => ({ label: name(item.label), value: item.value, detail: `${number.format(item.value)} · ${Math.round((item.value / total) * 100)}%` }));
}

function Block({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function MetricsView({ metrics, period, siteUrl }: { metrics: PlatformMetrics; period: MetricsPeriod; siteUrl: string }) {
  const current = PERIODS.find((item) => item.id === period)!;
  const empty = "Nenhuma visita neste período.";

  return (
    <>
      <section aria-label="Agora" className="grid gap-3 sm:grid-cols-2">
        <StatCard
          index={1}
          href={`/admin/metrics?periodo=${period}`}
          label="No site agora"
          value={number.format(metrics.online_site)}
          icon={Wifi}
          detail={metrics.online_pages.length ? metrics.online_pages.map((page) => `${page.label} (${page.value})`).join(" · ") : "ninguém nos últimos 2 minutos"}
        />
        <StatCard
          index={2}
          href="/admin/users?presence=online"
          label="Logados no sistema agora"
          value={number.format(metrics.online_app)}
          icon={LogIn}
          detail="clientes usando o sistema neste momento"
        />
      </section>

      <section aria-label="Visitantes" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PERIODS.map((item, index) => (
          <StatCard
            key={item.id}
            index={3 + index}
            href={`/admin/metrics?periodo=${item.id}`}
            label={`Visitantes — ${item.label.toLowerCase()}`}
            value={number.format(metrics.totals[item.total].visitors)}
            icon={ICONS[item.id]}
            detail={plural(metrics.totals[item.total].views, "página vista", "páginas vistas")}
          />
        ))}
      </section>

      <nav aria-label="Período" className="flex flex-wrap gap-2">
        {PERIODS.map((item) => (
          <IntentLink
            key={item.id}
            href={`/admin/metrics?periodo=${item.id}`}
            aria-current={item.id === period ? "page" : undefined}
            className={cn(buttonVariants({ variant: item.id === period ? "default" : "outline", size: "sm" }))}
          >
            {item.label}
          </IntentLink>
        ))}
      </nav>

      <Block title={`Visitantes — ${current.label.toLowerCase()}`} description={period === "hoje" ? "Por hora (horário de Brasília)." : period === "ano" ? "Por mês." : "Por dia."}>
        <BarChart
          data={metrics.series.map((point) => ({ label: point.label, value: point.visitors, detail: `${plural(point.visitors, "visitante", "visitantes")}, ${plural(point.views, "página", "páginas")}` }))}
          title={`Visitantes — ${current.label.toLowerCase()}`}
          valueLabel="Visitantes"
          pointLabel={period === "hoje" ? "Hora" : period === "ano" ? "Mês" : "Dia"}
          height={180}
        />
      </Block>

      <div className="grid gap-4 lg:grid-cols-2">
        <Block title="De onde vêm os visitantes" description="Por visitante, no período escolhido.">
          <BreakdownBars items={shares(metrics.sources)} emptyLabel={empty} />
        </Block>
        <Block title="Páginas mais vistas" description="Quantas vezes cada página foi aberta.">
          <BreakdownBars items={metrics.pages} emptyLabel={empty} />
        </Block>
        <Block title="Aparelhos" description="Celular, computador ou tablet.">
          <BreakdownBars items={shares(metrics.devices, (label) => DEVICES[label] ?? label)} emptyLabel={empty} />
        </Block>
        <Block title="Países" description="Informado pela Cloudflare.">
          <BreakdownBars items={shares(metrics.countries, (label) => regions.of(label) ?? label)} emptyLabel={empty} />
        </Block>
      </div>

      <Block title="Para saber de onde veio" description="WhatsApp e alguns aplicativos não dizem a origem e aparecem como “Direto”. Divulgue o link já marcado:">
        <ul className="grid gap-2 text-sm">
          {SHARE.map(([where, tag]) => (
            <li key={tag} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="w-52 text-muted-foreground">{where}</span>
              <code className="select-all break-all rounded bg-muted px-2 py-1 text-xs">{`${siteUrl}/?utm_source=${tag}`}</code>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          As palavras pesquisadas no Google não chegam ao site: elas ficam no Google Search Console. O mesmo visitante em dias diferentes conta uma vez por dia.
        </p>
      </Block>
    </>
  );
}
