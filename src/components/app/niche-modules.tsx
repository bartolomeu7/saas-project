import Link from "next/link";
import { visibleNavGroups } from "@/components/app/visible-nav";
import { Badge } from "@/components/ui/badge";
import { sortByShortcuts, type NicheProfile } from "@/config/niches";
import { cn } from "@/lib/utils";
import type { CompanyRole } from "@/types/company";

const moduleId = (href: string) => href.replace("/app/", "");

/** Atalhos para os módulos do ramo que estão ligados, na ordem dele. */
export function NicheModules({ profile, role, disabled }: { profile: NicheProfile; role: CompanyRole; disabled?: string[] }) {
  if (!profile.recommended_modules.length) return null;
  const items = sortByShortcuts(
    visibleNavGroups(role, disabled, profile.slug)
      .flatMap((group) => group.items)
      .filter((item) => profile.shortcut_order.includes(moduleId(item.href))),
    (item) => moduleId(item.href),
    profile.shortcut_order
  );

  return (
    <section aria-labelledby="dashboard-modules">
      <h2 id="dashboard-modules" className="prime-dashboard-section-title mb-3">
        Módulos para o seu ramo
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          const recommended = profile.recommended_modules.includes(moduleId(item.href));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex h-full flex-col gap-2 rounded-lg border bg-card p-3 transition-colors hover:border-primary/60",
                  recommended ? "border-primary/40" : "border-border"
                )}
              >
                <Icon className={cn("h-5 w-5", recommended ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                <span className="text-sm font-medium">{item.label}</span>
                {item.hint ? <span className="text-xs text-muted-foreground">{item.hint}</span> : null}
                {recommended ? <Badge className="w-fit">Recomendado</Badge> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
