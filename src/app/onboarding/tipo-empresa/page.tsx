import type { Metadata } from "next";
import { BusinessRegimeForm } from "@/components/onboarding/onboarding-forms";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { requirePendingOnboarding } from "@/lib/companies/onboarding";

export const metadata: Metadata = { title: "Tipo de empresa", robots: { index: false, follow: false } };

export default async function BusinessRegimePage() {
  const company = await requirePendingOnboarding();
  return (
    <OnboardingShell step={1} title="Qual é o seu tipo de empresa?" description="Usamos isso para ajustar o seu painel. Dá para mudar depois.">
      <BusinessRegimeForm current={company.business_regime ?? ""} />
    </OnboardingShell>
  );
}
