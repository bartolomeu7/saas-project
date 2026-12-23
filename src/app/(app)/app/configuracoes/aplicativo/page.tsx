import type { Metadata } from "next";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { getCurrentCompany } from "@/lib/companies/queries";
import { appSettingsNav } from "@/lib/settings/nav";
import { moduleName } from "@/config/niche-labels";

export const metadata: Metadata = { title: "Aplicativo" };

export default async function AppSettingsPage() {
  const { role, company } = (await getCurrentCompany())!;

  return (
    <SettingsPageShell title="Aplicativo" description="Use o Prime Ges como um aplicativo no celular." nav={appSettingsNav(role)}>
      <InstallAppCard salesName={moduleName(company.niche, "/app/vendas", "Vendas").label.toLowerCase()} />
    </SettingsPageShell>
  );
}
