import type { Metadata } from "next";
import { getCurrentCompany } from "@/lib/companies/queries";
import { moduleName } from "@/config/niche-labels";

/** Título da aba do navegador com o nome que o ramo dá ao módulo (o mesmo do menu). */
export async function moduleTitle(href: string, fallback: string): Promise<Metadata> {
  const current = await getCurrentCompany();
  return { title: moduleName(current?.company.niche, href, fallback).label };
}
