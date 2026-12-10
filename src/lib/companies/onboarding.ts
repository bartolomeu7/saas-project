import "server-only";

import { redirect } from "next/navigation";
import { ACCOUNT_BLOCKED_PATH, AccountInactiveError } from "@/lib/auth/account-status";
import { getCurrentUser } from "@/lib/auth/session";
import { evaluateSessionGate, SESSION_LIMIT_PATH } from "@/lib/auth/session-gate";
import { getCurrentCompany } from "@/lib/companies/queries";
import { requireLegalConsent } from "@/lib/legal/consent";
import { canEditCompany } from "@/lib/settings/nav";
import type { Company } from "@/types/company";

/** Telas 1 e 2 do onboarding: mesmas travas da criação da empresa; quem não precisa responder vai para o painel. */
export async function requirePendingOnboarding(): Promise<Company> {
  await requireLegalConsent();

  let current;
  try {
    current = await getCurrentCompany();
  } catch (error) {
    if (error instanceof AccountInactiveError) redirect(ACCOUNT_BLOCKED_PATH);
    throw error;
  }
  if (!current) redirect("/onboarding");
  if (current.company.onboarding_completed !== false || !canEditCompany(current.role)) redirect("/app");

  const user = await getCurrentUser().catch(() => null);
  if (user) {
    const gate = await evaluateSessionGate(user.id);
    if (gate === "blocked") redirect(SESSION_LIMIT_PATH);
    if (gate === "unverified") redirect(`${SESSION_LIMIT_PATH}?motivo=verificacao`);
  }

  return current.company;
}
