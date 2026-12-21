"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { visibleNavGroups } from "@/components/app/visible-nav";
import type { CompanyRole } from "@/types/company";
import { UserMenu } from "@/components/app/user-menu";
import { useUnseenOrders } from "@/components/app/notification-button";
import { Badge } from "@/components/ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { siteConfig } from "@/config/site";

/**
 * Navegação principal da área autenticada, construída sobre o componente
 * Sidebar do shadcn/ui: recolhe para ícones no desktop, vira drawer
 * (Sheet) no mobile e mantém o estado ativo por rota. Os grupos e a
 * habilitação de cada item continuam vindo de `nav-items.ts`.
 */
export function AppSidebar({
  userName,
  userEmail,
  role,
  disabledModules,
  niche,
}: {
  userName?: string | null;
  userEmail?: string | null;
  role: CompanyRole;
  disabledModules?: string[];
  niche?: string | null;
}) {
  const pathname = usePathname();
  const unseenOrders = useUnseenOrders();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon" className="prime-app-sidebar border-sidebar-border">
      <SidebarHeader className="prime-app-sidebar__brand h-16 justify-center border-b border-sidebar-border px-3">
        <Link
          href="/app"
          onClick={() => isMobile && setOpenMobile(false)}
          className="flex items-center gap-2 rounded-md px-1 font-semibold tracking-tight outline-none ring-sidebar-ring focus-visible:ring-2"
          aria-label={`${siteConfig.name} — ir para o Dashboard`}
        >
          <Image
            src="/logo.png"
            alt=""
            width={28}
            height={28}
            priority
            style={{ width: 28, height: 28 }}
            className="shrink-0"
          />
          <span className="truncate text-[15px] group-data-[collapsible=icon]:hidden">
            {siteConfig.name}
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-2">
        <nav aria-label="Navegação principal" className="flex flex-col">
        {visibleNavGroups(role, disabledModules, niche).map((group, index) => (
          <SidebarGroup key={group.label ?? `group-${index}`} className="py-1.5">
            {group.label && (
              <SidebarGroupLabel className="h-7 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/60">
                {group.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/app" && !!pathname?.startsWith(`${item.href}/`));

                  if (!item.enabled) {
                    return (
                      <SidebarMenuItem key={item.label}>
                        <SidebarMenuButton
                          disabled
                          aria-disabled="true"
                          tooltip={`${item.label} — em breve`}
                          className="text-sidebar-foreground/55"
                        >
                          <Icon strokeWidth={1.75} />
                          <span>{item.label}</span>
                          <Badge
                            variant="muted"
                            className="ml-auto px-1.5 py-0 text-[10px] font-medium group-data-[collapsible=icon]:hidden"
                          >
                            Em breve
                          </Badge>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  return (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.hint ? `${item.label} — ${item.hint}` : item.label}
                        className="prime-app-nav-item relative text-sidebar-foreground/75 data-[active=true]:bg-gradient-to-r data-[active=true]:from-primary/25 data-[active=true]:to-primary/5 data-[active=true]:font-medium data-[active=true]:text-primary-text data-[active=true]:before:absolute data-[active=true]:before:inset-y-1.5 data-[active=true]:before:left-0 data-[active=true]:before:w-0.5 data-[active=true]:before:rounded-full data-[active=true]:before:bg-primary-text"
                      >
                        <Link
                          href={item.href}
                          aria-current={isActive ? "page" : undefined}
                          onClick={() => isMobile && setOpenMobile(false)}
                        >
                          <Icon strokeWidth={1.75} />
                          <span>{item.label}</span>
                          {item.href === "/app/pedidos" && unseenOrders > 0 ? (
                            <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-semibold text-white group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:right-0 group-data-[collapsible=icon]:top-0 group-data-[collapsible=icon]:h-3.5 group-data-[collapsible=icon]:min-w-3.5 group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:text-[9px]">
                              {unseenOrders > 99 ? "99+" : unseenOrders}
                              <span className="sr-only"> não vistos</span>
                            </span>
                          ) : null}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <UserMenu name={userName} email={userEmail} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
