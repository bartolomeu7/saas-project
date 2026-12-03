import type { Metadata } from "next";
import { AnamnesisTemplateEditor } from "@/components/app/anamnesis-settings";
import { NoAccess } from "@/components/app/no-access";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { getAnamnesisTemplate } from "@/lib/anamnesis/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { appSettingsNav, canEditCompany } from "@/lib/settings/nav";

export const metadata: Metadata = { title: "Anamnese" };

export default async function AnamnesisSettingsPage() {
  const { company, role } = (await getCurrentCompany())!;
  if (!canEditCompany(role)) return <NoAccess area="a Anamnese" />;
  const template = await getAnamnesisTemplate(company.id);

  return (
    <SettingsPageShell
      title="Anamnese"
      description="As perguntas da ficha de saúde do cliente. Pergunte só o necessário para o atendimento. Quem pode ver as respostas é definido em Equipe."
      nav={appSettingsNav(role)}
    >
      {/* sem key: recriar o editor depois de salvar apagaria o aviso "Perguntas salvas." */}
      <AnamnesisTemplateEditor questions={template.questions} />
    </SettingsPageShell>
  );
}
