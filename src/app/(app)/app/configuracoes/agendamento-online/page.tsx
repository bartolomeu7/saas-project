import type { Metadata } from "next";
import { NoAccess } from "@/components/app/no-access";
import { BookingLinkBox } from "@/components/booking/booking-link-box";
import { BookingSettingsForm } from "@/components/booking/booking-settings-form";
import { SettingsPageShell } from "@/components/settings/settings-page-shell";
import { siteConfig } from "@/config/site";
import { bookingLink } from "@/lib/booking/messages";
import { getBookingSettings, listBookingOptions } from "@/lib/booking/queries";
import { getCurrentCompany } from "@/lib/companies/queries";
import { appSettingsNav, canEditCompany } from "@/lib/settings/nav";

export const metadata: Metadata = { title: "Agendamento online" };

export default async function BookingSettingsPage() {
  const { company, role } = (await getCurrentCompany())!;
  if (!canEditCompany(role)) return <NoAccess area="o Agendamento online" />;
  const [settings, options] = await Promise.all([getBookingSettings(company.id), listBookingOptions(company.id)]);

  return (
    <SettingsPageShell
      title="Agendamento online"
      description="Seus clientes escolhem um horário livre por um link e você aprova cada pedido em Agenda › Pedidos online. O horário só fica reservado depois da sua aprovação."
      nav={appSettingsNav(role)}
    >
      <div className="grid gap-6">
        {settings ? <BookingLinkBox url={bookingLink(siteConfig.url, settings.slug)} enabled={settings.enabled} /> : null}
        <BookingSettingsForm
          key={settings?.updated_at ?? "novo"}
          values={{
            enabled: settings?.enabled ?? false,
            min_notice_hours: settings?.min_notice_hours ?? 2,
            max_days_ahead: settings?.max_days_ahead ?? 30,
            step_minutes: settings?.step_minutes ?? 30,
            notice: settings?.notice ?? "",
          }}
          services={options.services}
          professionals={options.professionals}
        />
      </div>
    </SettingsPageShell>
  );
}
