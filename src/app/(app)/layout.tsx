import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCOUNT_BLOCKED_PATH, AccountInactiveError } from "@/lib/auth/account-status";
import { getCurrentUser, getCurrentProfile } from "@/lib/auth/session";
import { getClerkInternalUserId } from "@/lib/auth/clerk-session";
import { getCurrentCompany } from "@/lib/companies/queries";
import { onboardingStepPath } from "@/config/niches";
import { canEditCompany } from "@/lib/settings/nav";
import { AppShell } from "@/components/app/app-shell";
import { ClerkAppProvider } from "@/components/clerk/clerk-app-provider";
import { ThemeSync } from "@/components/settings/theme-sync";
import { PwaSetup } from "@/components/pwa/pwa-setup";
import { THEME_INIT_SCRIPT } from "@/lib/settings/theme";
import { getMyConsentStatus } from "@/lib/legal/consent";
import { evaluateSessionGate, SESSION_LIMIT_PATH } from "@/lib/auth/session-gate";
import { getMaintenanceState } from "@/lib/maintenance-state";
import { MaintenanceBanner } from "@/components/maintenance/maintenance-banner";

// Toda a área autenticada depende da sessão: nunca é pré-renderizada no build. Sem isto o Next tentava gerar
// /app/* estaticamente e, num ambiente sem credenciais (Preview), o construtor do cliente Supabase lançava
// "supabaseKey is required" no build. Em runtime, credencial ausente continua falhando alto (não é mascarada).
export const dynamic = "force-dynamic";

// Toda a área autenticada fica fora do índice de busca (defesa em profundidade; o acesso é protegido pela autenticação).
// Páginas filhas só definem `title`: o `robots` daqui é herdado, pois nenhuma delas o sobrescreve (há teste para isso).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Layout da área autenticada.
 *
 * A proteção de "usuário logado" acontece no middleware, antes de
 * qualquer render acontecer aqui. Este layout adiciona a segunda regra
 * de acesso: usuário autenticado mas SEM empresa ainda é redirecionado
 * para /onboarding (fora deste route group, para não cair num loop).
 */
export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Tudo o que o layout precisa saber é lido de uma vez só (são consultas independentes): identidade, perfil, empresa,
  // vaga de sessão e consentimento. As decisões abaixo continuam na mesma ordem de antes.
  let shell;
  try {
    shell = await Promise.all([
      getCurrentUser(),
      getCurrentProfile(),
      getCurrentCompany(),
      getClerkInternalUserId().then((id) => (id ? evaluateSessionGate(id) : ("allowed" as const))),
      getMyConsentStatus(),
    ]);
  } catch (error) {
    // Segunda camada (o middleware já barra): conta inativa/suspensa não vê o app.
    if (error instanceof AccountInactiveError) {
      redirect(ACCOUNT_BLOCKED_PATH);
    }
    throw error;
  }
  const [user, profile, current, gate, consent] = shell;

  // Limite de sessões simultâneas da conta: sessão nova acima do limite vai para /acesso-sessoes (as já aceitas seguem).
  if (gate === "blocked") redirect(SESSION_LIMIT_PATH);
  // sessão ainda não validada (Clerk/serviço indisponível): negada só a esta sessão, de forma temporária
  if (gate === "unverified") redirect(`${SESSION_LIMIT_PATH}?motivo=verificacao`);

  // Consentimento legal vigente (Termos + Política) antes de qualquer outra regra: sem ele, /aceite-termos.
  if (!consent.complete) redirect("/aceite-termos");

  if (!current) {
    redirect("/onboarding");
  }

  // Empresa nova responde tipo e ramo antes de usar o app (retoma de onde parou). Funcionário não responde.
  if (current.company.onboarding_completed === false && canEditCompany(current.role)) {
    redirect(onboardingStepPath(current.company));
  }

  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  // Aviso de manutenção programada (cache curto e falha aberta: nunca derruba o app).
  const maintenance = await getMaintenanceState();
  const isSuperAdmin = profile?.role === "super_admin" && profile?.status === "active";

  return (
    <ClerkAppProvider>
      {/* Tema escolhido em Configurações → Aparência: aplicado antes da primeira pintura (sem piscar) e mantido em dia. */}
      <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      <ThemeSync />
      <PwaSetup />
      <AppShell
        company={current.company}
        role={current.role}
        userName={profile?.full_name}
        userEmail={user?.email}
        defaultOpen={defaultOpen}
        banner={<MaintenanceBanner initial={maintenance} isSuperAdmin={isSuperAdmin} />}
      >
        {children}
      </AppShell>
    </ClerkAppProvider>
  );
}
