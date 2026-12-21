import { NAV_GROUPS, type NavGroup } from "@/components/app/nav-items";
import { moduleName } from "@/config/niche-labels";
import { canAccessPath } from "@/lib/permissions/matrix";
import type { CompanyRole } from "@/types/company";

/**
 * Menu visível para o papel: esconde os módulos que o papel não pode usar (Financeiro, Relatórios, Fornecedores,
 * Compras para funcionário). A tela de cada módulo também confere a permissão — esconder o item é só conforto.
 * `disabled` são os módulos que a empresa desligou; o endereço deles continua abrindo.
 */
export function visibleNavGroups(role: CompanyRole | null | undefined, disabled: string[] = [], niche?: string | null): NavGroup[] {
  return namedNavGroups(niche).map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessPath(role, item.href) && !disabled.includes(item.href.replace("/app/", "")) && !(item.requires && disabled.includes(item.requires))),
  })).filter((group) => group.items.length > 0);
}

/** O menu com os nomes do ramo (e a dica de cada módulo); ramo genérico = os nomes de sempre. */
export function namedNavGroups(niche?: string | null): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      const named = moduleName(niche, item.href, item.label);
      return { ...item, ...named, alias: named.label === item.label ? undefined : item.label };
    }),
  }));
}
