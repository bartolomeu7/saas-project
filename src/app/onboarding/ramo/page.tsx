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
    <OnboardingShell step={2} title="Qual é o seu ramo de atividade?" description="Cada ramo já vem com os módulos que costuma usar. Você confere no próximo passo.">
      <NicheForm current={company.niche && company.niche !== "generico" ? company.niche : nicheFromBusinessType(company.business_type)} />
    </OnboardingShell>
  );
}
