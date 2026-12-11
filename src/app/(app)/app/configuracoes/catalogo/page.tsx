import type { Metadata } from "next";
import { NoAccess } from "@/components/app/no-access";
import { BookingLinkBox } from "@/components/booking/booking-link-box";
import { CatalogSettingsForm } from "@/components/catalog/catalog-settings-form";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { siteConfig } from "@/config/site";
import { suggestSlug } from "@/lib/catalog/order";
import { getCatalogSettings } from "@/lib/catalog/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { appSettingsNav, canEditCompany } from "@/lib/settings/nav";

export const metadata: Metadata = { title: "Catálogo online" };

export default async function CatalogSettingsPage() {
  const { company, role } = (await getCurrentCompany())!;
  if (!canEditCompany(role)) return <NoAccess area="o Catálogo online" />;
  const settings = await getCatalogSettings(company.id);

  return (
    <SettingsPageShell
      title="Catálogo online"
      description="Seus clientes montam um pedido por um link, sem login. O pedido aparece em Pedidos online e eles podem avisar você pelo WhatsApp. Aparecem os produtos ativos, com preço e marcados como “Mostrar no catálogo online”."
      nav={appSettingsNav(role)}
    >
      <div className="grid gap-6">
        {settings ? (
          <BookingLinkBox url={`${siteConfig.url}/loja/${settings.slug}`} enabled={settings.enabled} label="Endereço do catálogo" shareText="Faça o seu pedido" />
        ) : null}
        <CatalogSettingsForm
          key={settings?.updated_at ?? "novo"}
          values={{
            enabled: settings?.enabled ?? false,
            slug: settings?.slug ?? suggestSlug(company.name),
            whatsapp: settings ? settings.whatsapp : (company.whatsapp ?? null),
            delivery_fee_type: settings?.delivery_fee_type ?? "disabled",
            delivery_fee_value: Number(settings?.delivery_fee_value ?? 0),
            neighborhoods: settings?.neighborhoods ?? [],
          }}
        />
      </div>
    </SettingsPageShell>
  );
}
