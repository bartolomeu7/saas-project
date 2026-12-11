import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { createSessionClient } from "@/lib/supabase/server";
import { AccountInactiveError } from "@/lib/auth/account-status";

export const dynamic = "force-dynamic";

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

/** Quantos pedidos do catálogo ainda não foram vistos (o sino do painel pergunta de tempos em tempos). */
export async function GET() {
  let current;
  try {
    current = await getCurrentCompany();
  } catch (error) {
    if (error instanceof AccountInactiveError) return reply({ enabled: false }, 403);
    throw error;
  }
  if (!current) return reply({ enabled: false }, 401);

  const supabase = await createSessionClient();
  const [settings, unseen] = await Promise.all([
    supabase.from("catalog_settings").select("enabled").eq("company_id", current.company.id).maybeSingle(),
    supabase.from("catalog_orders").select("number", { count: "exact" }).eq("company_id", current.company.id).is("seen_at", null).order("number", { ascending: false }).limit(1),
  ]);
  if (settings.error || unseen.error) return reply({ error: "indisponível" }, 503);
  return reply({ enabled: settings.data?.enabled ?? false, count: unseen.count ?? 0, latest: unseen.data?.[0]?.number ?? 0 });
}
