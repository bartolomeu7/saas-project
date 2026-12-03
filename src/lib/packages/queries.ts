import "server-only";

import { createSessionClient } from "@/lib/supabase/server";
import type { UsableCredit } from "@/lib/packages/parse";

export interface PackageModel {
  id: string;
  name: string;
  price: number;
  validity_days: number | null;
  status: "active" | "inactive";
  items: { service_id: string; service_name: string; sessions: number }[];
}

/** Modelos de pacote da empresa, com os serviços de cada um. */
export async function listServicePackages(companyId: string, onlyActive = false): Promise<PackageModel[]> {
  const supabase = await createSessionClient();
  let query = supabase
    .from("service_packages")
    .select("id,name,price,validity_days,status,service_package_items(service_id,sessions,position,services(name))")
    .eq("company_id", companyId)
    .order("name")
    .limit(200);
  if (onlyActive) query = query.eq("status", "active");
  const { data } = await query;
  type Row = {
    id: string; name: string; price: number; validity_days: number | null; status: "active" | "inactive";
    service_package_items: { service_id: string; sessions: number; position: number; services: { name: string } | null }[];
  };
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    id: row.id,
    name: row.name,
    price: Number(row.price),
    validity_days: row.validity_days,
    status: row.status,
    items: [...row.service_package_items]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({ service_id: item.service_id, service_name: item.services?.name ?? "Serviço", sessions: item.sessions })),
  }));
}

export interface CustomerPackageCredit {
  id: string;
  service_id: string;
  service_name: string;
  sessions: number;
  used: number;
  reserved: number;
  remaining: number;
}

export interface CustomerPackage {
  id: string;
  name: string;
  status: string;
  price: number;
  expires_on: string | null;
  sale_id: string;
  created_at: string;
  closed_reason: string | null;
  /** a venda do pacote ainda está a receber */
  unpaid: boolean;
  credits: CustomerPackageCredit[];
}

/** Pacotes comprados pelo cliente, com o saldo de cada serviço (usadas, agendadas e restantes). */
export async function listCustomerPackages(companyId: string, customerId: string): Promise<CustomerPackage[]> {
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("customer_packages")
    .select("id,name,status,price,expires_on,sale_id,created_at,closed_reason,sales(status,payment_status),customer_package_credits(id,service_id,sessions,services(name))")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(100);
  type Row = Omit<CustomerPackage, "credits" | "unpaid"> & {
    sales: { status: string; payment_status: string } | null;
    customer_package_credits: { id: string; service_id: string; sessions: number; services: { name: string } | null }[];
  };
  const rows = (data ?? []) as unknown as Row[];
  const creditIds = rows.flatMap((row) => row.customer_package_credits.map((credit) => credit.id));
  const balances = new Map<string, { used: number; reserved: number; remaining: number }>();
  if (creditIds.length) {
    const { data: found } = await supabase.from("customer_package_credit_balances").select("credit_id,used,reserved,remaining").in("credit_id", creditIds);
    for (const row of found ?? []) {
      if (row.credit_id) balances.set(row.credit_id, { used: Number(row.used), reserved: Number(row.reserved), remaining: Number(row.remaining) });
    }
  }
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    price: Number(row.price),
    expires_on: row.expires_on,
    sale_id: row.sale_id,
    created_at: row.created_at,
    closed_reason: row.closed_reason,
    unpaid: row.sales?.status === "completed" && row.sales.payment_status === "pending",
    credits: row.customer_package_credits.map((credit) => ({
      id: credit.id,
      service_id: credit.service_id,
      service_name: credit.services?.name ?? "Serviço",
      sessions: credit.sessions,
      ...(balances.get(credit.id) ?? { used: 0, reserved: 0, remaining: credit.sessions }),
    })),
  }));
}

/** Saldos que o cliente ainda pode usar num novo agendamento (pacote ativo, com sessão sobrando). */
export async function listUsableCredits(companyId: string, customerId: string): Promise<UsableCredit[]> {
  const packages = await listCustomerPackages(companyId, customerId);
  return packages
    .filter((pack) => pack.status === "active")
    .flatMap((pack) =>
      pack.credits
        .filter((credit) => credit.remaining > 0)
        .map((credit) => ({ credit_id: credit.id, service_id: credit.service_id, package_name: pack.name, remaining: credit.remaining, expires_on: pack.expires_on }))
    );
}
