import type { Metadata } from "next";
import { NoAccess } from "@/components/app/no-access";
import { MessageTemplateForm } from "@/components/settings/message-template-form";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getMessageTemplates } from "@/lib/messages/queries";
import { MESSAGE_KINDS } from "@/lib/messages/templates";
import { appSettingsNav, canEditCompany } from "@/lib/settings/nav";
import { nicheTexts } from "@/config/niche-labels";

export const metadata: Metadata = { title: "Mensagens" };

export default async function MessageSettingsPage() {
  const { company, role } = (await getCurrentCompany())!;
  if (!canEditCompany(role)) return <NoAccess area="as Mensagens" />;
  const templates = await getMessageTemplates(company.id, true);

  return (
    <SettingsPageShell title="Mensagens" description="O texto que os botões de WhatsApp abrem. Nada é enviado sozinho: você confere e toca em enviar." nav={appSettingsNav(role)}>
      <div className="grid gap-4">
        {MESSAGE_KINDS.map((info) => (
          <MessageTemplateForm key={info.kind} kind={info.kind} saved={templates[info.kind] ?? null} companyName={company.name} exampleService={nicheTexts(company.niche).exampleService} />
        ))}
      </div>
    </SettingsPageShell>
  );
}
