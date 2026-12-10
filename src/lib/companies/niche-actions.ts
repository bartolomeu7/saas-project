"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BUSINESS_REGIMES, disabledModules, isNicheSlug } from "@/config/niches";
import type { ActionResult } from "@/lib/auth/actions";
import { createSessionClient } from "@/lib/supabase/server";
import { cleanText } from "@/lib/validations/common";

const REGIME_ERROR = "Escolha o tipo da sua empresa.";
const NICHE_ERROR = "Escolha o ramo de atividade.";
const CUSTOM_ERROR = "Descreva o ramo com no máximo 80 caracteres.";

function readRegime(formData: FormData): string | null {
  const value = String(formData.get("businessRegime") ?? "");
  return BUSINESS_REGIMES.some((regime) => regime.value === value) ? value : null;
}

function readNiche(formData: FormData): { niche: string; custom: string | null } | { error: string } {
  const niche = String(formData.get("niche") ?? "");
  if (!isNicheSlug(niche)) return { error: NICHE_ERROR };
  // O texto livre só vale para "Outro".
  const custom = niche === "generico" ? cleanText(String(formData.get("nicheCustom") ?? "")).replace(/\s+/g, " ").trim() : "";
  if (custom.length > 80) return { error: CUSTOM_ERROR };
  return { niche, custom: custom || null };
}

/** Grava pela função do banco (que confere o papel). Devolve a mensagem de erro ou null. */
async function save(
  args: { p_business_regime?: string; p_niche?: string; p_niche_custom?: string | null } | { p_disabled: string[]; p_complete?: boolean }
): Promise<string | null> {
  const fn = "p_disabled" in args ? "update_company_modules" : "update_company_niche";
  const supabase = (await createSessionClient()) as unknown as {
    rpc(fn: string, params: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
  };
  const { error } = await supabase.rpc(fn, args);
  if (!error) return null;
  if (error.message.startsWith("Apenas o proprietário")) return error.message;
  console.error(`[onboarding] ${fn}() falhou:`, error.message);
  return "Não foi possível salvar agora. Tente novamente.";
}

export async function saveBusinessRegimeAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const regime = readRegime(formData);
  if (!regime) return { error: REGIME_ERROR };
  const error = await save({ p_business_regime: regime });
  if (error) return { error };
  redirect("/onboarding/ramo");
}

export async function saveNicheAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const niche = readNiche(formData);
  if ("error" in niche) return niche;
  const error = await save({ p_niche: niche.niche, p_niche_custom: niche.custom });
  if (error) return { error };
  redirect("/onboarding/modulos");
}

const chosenModules = (formData: FormData) => disabledModules(formData.getAll("module").map(String));

export async function finishOnboardingAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const error = await save({ p_disabled: chosenModules(formData), p_complete: true });
  if (error) return { error };
  revalidatePath("/app", "layout");
  redirect("/app");
}

/** Configurações → Empresa → Módulos. */
export async function updateModulesSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const error = await save({ p_disabled: chosenModules(formData) });
  if (error) return { error };
  revalidatePath("/app", "layout");
  return { success: "Módulos salvos." };
}

/** Configurações → Empresa. */
export async function updateNicheSettingsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const niche = readNiche(formData);
  if ("error" in niche) return niche;
  // "nao_informado" (empresa antiga que ainda não respondeu) fica como está.
  const regime = readRegime(formData);
  const error = await save({ p_business_regime: regime ?? undefined, p_niche: niche.niche, p_niche_custom: niche.custom });
  if (error) return { error };
  revalidatePath("/app", "layout");
  return { success: "Tipo e ramo salvos." };
}
