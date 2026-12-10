import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NicheForm } from "@/components/onboarding/onboarding-forms";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { nicheFromBusinessType, onboardingStepPath } from "@/config/niches";
import { requirePendingOnboarding } from "@/lib/companies/onboarding";

export const metadata: Metadata = { title: "Ramo de atividade", robots: { index: false, follow: false } };

export default async function NichePage() {
  const company = await requirePendingOnboarding();
  // Sem a primeira resposta não há segunda tela.
  const step = onboardingStepPath(company);
  if (step !== "/onboarding/ramo") redirect(step);
  return (
    <OnboardingShell step={2} title="Qual é o seu ramo de atividade?" description="O painel passa a destacar o que mais importa para você. Nada fica escondido.">
      <NicheForm current={nicheFromBusinessType(company.business_type)} />
    </OnboardingShell>
  );
}
