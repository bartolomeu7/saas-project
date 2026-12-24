import type { Metadata } from "next";
import { NoAccess } from "@/components/app/no-access";
import { BookingLinkBox } from "@/components/booking/booking-link-box";
import { CatalogSettingsForm } from "@/components/catalog/catalog-settings-form";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { siteConfig } from "@/config/site";
import { nicheFromBusinessType } from "@/config/niches";
import { formatAddress } from "@/lib/catalog/hours";
import { PAYMENT_METHODS, suggestSlug } from "@/lib/catalog/order";
import { catalogStyle, styledLayout } from "@/lib/catalog/styles";
import { getCatalogSettings } from "@/lib/catalog/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { appSettingsNav, canEditCompany } from "@/lib/settings/nav";
import { moduleName, nouns, productGender } from "@/config/niche-labels";

export const metadata: Metadata = { title: "Catálogo online" };

export default async function CatalogSettingsPage() {
  const { company, role } = (await getCurrentCompany())!;
  if (!canEditCompany(role)) return <NoAccess area="o Catálogo online" />;
  const settings = await getCatalogSettings(company.id);
  const niche = company.niche ?? nicheFromBusinessType(company.business_type);
  const { sections } = styledLayout(niche, catalogStyle(settings?.style ?? null, niche));
  const products = nouns(company.niche).products;
  const art = productGender(company.niche).art;
  const productsName = moduleName(company.niche, "/app/produtos", "Produtos").label;
  // o banco só deixa mostrar o endereço com rua e cidade cadastradas
  const companyAddress = company.address?.trim() && company.city?.trim()
    ? formatAddress({ street: company.address, number: company.address_number ?? null, complement: company.complement ?? null, neighborhood: company.neighborhood ?? null, city: company.city, state: company.state ?? null })
    : null;

  return (
    <SettingsPageShell
      title="Catálogo online"
      description={`Seus clientes montam um pedido por um link, sem login. O pedido aparece em Pedidos online e eles podem avisar você pelo WhatsApp. Aparecem ${art}s ${products} ativ${art}s, com preço e marcad${art}s como “Mostrar no catálogo online”.`}
      nav={appSettingsNav(role)}
    >
      <div className="grid gap-6">
        {settings ? (
          <BookingLinkBox url={`${siteConfig.url}/loja/${settings.slug}`} enabled={settings.enabled} label="Endereço do catálogo" shareText="Faça o seu pedido" />
        ) : null}
        {sections.length ? (
          <p className="text-sm text-muted-foreground">
            O seu catálogo tem as seções {sections.join(", ")}. Para um item aparecer em uma delas, dê a ele em {productsName} uma categoria com o mesmo nome; os demais ficam em {sections[0]}.
          </p>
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
            background_color: settings?.background_color ?? null,
            style: settings?.style ?? null,
            hours: settings?.hours ?? null,
            accept_when_closed: settings?.accept_when_closed ?? false,
            min_order: Number(settings?.min_order ?? 0),
            payment_methods: settings?.payment_methods ?? PAYMENT_METHODS.map((method) => method.id),
            eta_min: settings?.eta_min ?? null,
            eta_max: settings?.eta_max ?? null,
            show_address: settings?.show_address ?? false,
          }}
          niche={niche}
          companyAddress={companyAddress}
        />
      </div>
    </SettingsPageShell>
  );
}
