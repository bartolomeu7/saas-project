import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ModulesForm } from "@/components/onboarding/onboarding-forms";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { defaultModules, getNicheProfile, onboardingStepPath } from "@/config/niches";
import { requirePendingOnboarding } from "@/lib/companies/onboarding";

export const metadata: Metadata = { title: "Módulos", robots: { index: false, follow: false } };

export default async function ModulesPage() {
  const company = await requirePendingOnboarding();
  const step = onboardingStepPath(company);
  if (step !== "/onboarding/ramo") redirect(step);
  const niche = getNicheProfile(company.niche);
  return (
    <OnboardingShell step={3} title="Quais módulos você vai usar?" description="Já marcamos os do seu ramo. Dá para mudar quando quiser em Configurações.">
      <ModulesForm essential={niche.recommended_modules} enabled={defaultModules(niche)} niche={niche.slug} />
    </OnboardingShell>
  );
}
