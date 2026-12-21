"use client";

import type { ReactNode } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { Header } from "@/components/app/header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { FlashToast } from "@/components/app/flash-toast";
import { PresenceHeartbeat } from "@/components/presence-heartbeat";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Company, CompanyRole } from "@/types/company";

/**
 * Casca da área autenticada: SidebarProvider (shadcn/ui) + header + conteúdo.
 * O estado recolhido/expandido da sidebar é persistido em cookie pelo próprio
 * SidebarProvider e lido no layout do servidor (`defaultOpen`).
 */
export function AppShell({
  company,
  role,
  userName,
  userEmail,
  defaultOpen = true,
  banner,
  children,
}: {
  company: Company;
  role: CompanyRole;
  userName?: string | null;
  userEmail?: string | null;
  defaultOpen?: boolean;
  /** Faixa de avisos da plataforma (manutenção programada), acima do cabeçalho. */
  banner?: ReactNode;
  children: ReactNode;
}) {
  return (
    <TooltipProvider delayDuration={200}>
      <PresenceHeartbeat />
      <FlashToast />
      <SidebarProvider defaultOpen={defaultOpen}>
        {/* Primeiro elemento focável da página (antes da sidebar). */}
        <a
          href="#conteudo-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
        >
          Pular para o conteúdo
        </a>
        <AppSidebar userName={userName} userEmail={userEmail} role={role} disabledModules={company.disabled_modules} niche={company.niche} />
        {/* SidebarInset já renderiza o landmark <main>; o alvo do skip link é um <div>. */}
        <SidebarInset className="prime-app-main min-w-0 bg-background">
          {banner}
          <Header company={company} role={role} />
          <div id="conteudo-principal" className="flex-1" tabIndex={-1}>
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
