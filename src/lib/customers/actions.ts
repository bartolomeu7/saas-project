"use server";

import { flash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createSessionClient } from "@/lib/supabase/server";
import { getCurrentCompany } from "@/lib/companies/queries";
import { getCurrentUser } from "@/lib/auth/session";
import { customerSchema } from "@/lib/validations/customer";
import { documentVariants } from "@/lib/validations/document";
import { writeAuditLog } from "@/lib/audit/log";
import { AUDIT_ACTIONS } from "@/types/audit";
import type { ActionResult } from "@/lib/auth/actions";
import { MAX_IMPORT, phoneKey, planImport, type ImportPlan, type ImportRow } from "@/lib/customers/import";

/**
 * Extrai e valida os campos do formulário de cliente a partir de um
 * FormData. company_id NUNCA é lido do formulário — é sempre resolvido
 * a partir da empresa atual do usuário autenticado.
 */
function parseCustomerForm(formData: FormData) {
  return customerSchema.safeParse({
    name: formData.get("name"),
    document: formData.get("document"),
    phone: formData.get("phone"),
    whatsapp: formData.get("whatsapp"),
    email: formData.get("email"),
    address: formData.get("address"),
    addressNumber: formData.get("addressNumber"),
    complement: formData.get("complement"),
    neighborhood: formData.get("neighborhood"),
    city: formData.get("city"),
    state: formData.get("state"),
    postalCode: formData.get("postalCode"),
    notes: formData.get("notes"),
    birthDate: formData.get("birthDate"),
    preferences: formData.get("preferences"),
    status: formData.get("status") || "active",
  });
}

/** Já existe OUTRO cliente da empresa com este CPF/CNPJ (com ou sem pontuação)? */
async function documentInUse(companyId: string, document: string | null, excludeId?: string): Promise<boolean> {
  if (!document) return false;
  const supabase = await createSessionClient();
  let query = supabase.from("customers").select("id").eq("company_id", companyId).in("document", documentVariants(document)).limit(1);
  if (excludeId) query = query.neq("id", excludeId);
  const { data } = await query;
  return (data ?? []).length > 0;
}

/** Mesmo nome (sem diferença de maiúscula) e mesmo telefone: é o mesmo cadastro de novo. */
async function samePersonExists(companyId: string, name: string, phone: string | null): Promise<boolean> {
  const key = phoneKey(phone);
  if (!key) return false;
  const supabase = await createSessionClient();
  const { data } = await supabase.from("customers").select("phone, whatsapp").eq("company_id", companyId).ilike("name", name.replace(/[\\%_]/g, "\\$&")).limit(50);
  return (data ?? []).some((c) => phoneKey(c.phone) === key || phoneKey(c.whatsapp) === key);
}

/** Cria um novo cliente na empresa do usuário autenticado. */
export async function createCustomerAction(
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = parseCustomerForm(formData);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  if (await documentInUse(current.company.id, parsed.data.document)) {
    return { error: "Já existe um cliente com esse documento." };
  }

  if (await samePersonExists(current.company.id, parsed.data.name, parsed.data.phone)) {
    return { error: "Já existe um cliente com esse nome e telefone." };
  }

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      company_id: current.company.id,
      name: parsed.data.name,
      document: parsed.data.document,
      phone: parsed.data.phone,
      whatsapp: parsed.data.whatsapp,
      email: parsed.data.email,
      address: parsed.data.address,
      address_number: parsed.data.addressNumber,
      complement: parsed.data.complement,
      neighborhood: parsed.data.neighborhood,
      city: parsed.data.city,
      state: parsed.data.state,
      postal_code: parsed.data.postalCode,
      notes: parsed.data.notes,
      birth_date: parsed.data.birthDate,
      preferences: parsed.data.preferences,
      status: parsed.data.status,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "Não foi possível salvar o cliente. Tente novamente." };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: data.id,
    action: AUDIT_ACTIONS.CUSTOMER_CREATED,
    metadata: { name: parsed.data.name },
  });

  revalidatePath("/app");
  revalidatePath("/app/clientes");
  await flash("Cliente cadastrado.");
  redirect(`/app/clientes/${data.id}`);
}

/** Cadastro curto (nome e telefone) feito de dentro da Agenda: mesmas regras do cadastro completo, sem redirecionar. */
export async function quickCreateCustomerAction(
  name: string,
  phone: string
): Promise<{ error: string } | { id: string; name: string; phone: string | null }> {
  const parsed = customerSchema.safeParse({ name: String(name ?? ""), phone: String(phone ?? ""), status: "active" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({ company_id: current.company.id, name: parsed.data.name, phone: parsed.data.phone, status: parsed.data.status })
    .select("id")
    .single();
  if (error || !data) return { error: "Não foi possível salvar o cliente. Tente novamente." };

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: data.id,
    action: AUDIT_ACTIONS.CUSTOMER_CREATED,
    metadata: { name: parsed.data.name },
  });

  revalidatePath("/app/clientes");
  return { id: data.id, name: parsed.data.name, phone: parsed.data.phone };
}

/**
 * Atualiza um cliente existente. O `id` é passado por bind (não vem do
 * formulário) e o company_id nunca é alterado aqui — RLS + o trigger
 * `customers_protect_company_id` garantem isso mesmo que fosse tentado.
 */
export async function updateCustomerAction(
  id: string,
  _prevState: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const parsed = parseCustomerForm(formData);

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const current = await getCurrentCompany();
  if (!current) {
    return { error: "Nenhuma empresa encontrada para o usuário atual." };
  }

  if (await documentInUse(current.company.id, parsed.data.document, id)) {
    return { error: "Já existe um cliente com esse documento." };
  }

  const supabase = await createSessionClient();

  // Lido antes do update só para saber se birth_date/preferences
  // realmente mudaram — permite registrar eventos de auditoria
  // específicos além do customer_updated genérico, sem duplicar lógica.
  const { data: before } = await supabase
    .from("customers")
    .select("birth_date, preferences")
    .eq("id", id)
    .eq("company_id", current.company.id)
    .maybeSingle();

  const { data: updatedRows, error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      document: parsed.data.document,
      phone: parsed.data.phone,
      whatsapp: parsed.data.whatsapp,
      email: parsed.data.email,
      address: parsed.data.address,
      address_number: parsed.data.addressNumber,
      complement: parsed.data.complement,
      neighborhood: parsed.data.neighborhood,
      city: parsed.data.city,
      state: parsed.data.state,
      postal_code: parsed.data.postalCode,
      notes: parsed.data.notes,
      birth_date: parsed.data.birthDate,
      preferences: parsed.data.preferences,
      status: parsed.data.status,
    })
    // Redundante com a RLS de propósito (defesa em profundidade): mesmo
    // que a policy falhe por algum motivo, esta cláusula garante que só
    // atualizamos um cliente da própria empresa.
    .eq("id", id)
    .eq("company_id", current.company.id)
    .select("id");

  if (error) {
    return { error: "Não foi possível salvar as alterações. Tente novamente." };
  }

  if (!updatedRows || updatedRows.length === 0) {
    return { error: "Cliente não encontrado. O cadastro pode ter sido removido ou ser de outra empresa." };
  }

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: id,
    action: AUDIT_ACTIONS.CUSTOMER_UPDATED,
    metadata: { name: parsed.data.name, status: parsed.data.status },
  });

  if (before && before.birth_date !== parsed.data.birthDate) {
    await writeAuditLog(supabase, {
      companyId: current.company.id,
      actorUserId: user?.id ?? null,
      entityType: "customer",
      entityId: id,
      action: AUDIT_ACTIONS.CUSTOMER_BIRTH_DATE_UPDATED,
    });
  }

  if (
    before &&
    JSON.stringify(before.preferences ?? {}) !== JSON.stringify(parsed.data.preferences ?? {})
  ) {
    await writeAuditLog(supabase, {
      companyId: current.company.id,
      actorUserId: user?.id ?? null,
      entityType: "customer",
      entityId: id,
      action: AUDIT_ACTIONS.CUSTOMER_PREFERENCES_UPDATED,
    });
  }

  revalidatePath("/app");
  revalidatePath("/app/clientes");
  revalidatePath(`/app/clientes/${id}`);
  await flash("Cliente atualizado.");
  redirect(`/app/clientes/${id}`);
}

/**
 * "Exclusão" de cliente nesta etapa é lógica: define status = inactive.
 * Ver docs/architecture.md para a justificativa dessa escolha.
 */
export async function deactivateCustomerAction(id: string): Promise<void> {
  const current = await getCurrentCompany();
  if (!current) {
    return;
  }

  const supabase = await createSessionClient();
  await supabase
    .from("customers")
    .update({ status: "inactive" })
    .eq("id", id)
    .eq("company_id", current.company.id);

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: id,
    action: AUDIT_ACTIONS.CUSTOMER_DEACTIVATED,
  });

  revalidatePath("/app");
  revalidatePath("/app/clientes");
  revalidatePath(`/app/clientes/${id}`);
  await flash("Cliente inativado.");
  redirect("/app/clientes");
}

/** Reativa um cliente previamente desativado (status = active). */
export async function reactivateCustomerAction(id: string): Promise<void> {
  const current = await getCurrentCompany();
  if (!current) {
    return;
  }

  const supabase = await createSessionClient();
  await supabase
    .from("customers")
    .update({ status: "active" })
    .eq("id", id)
    .eq("company_id", current.company.id);

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: id,
    action: AUDIT_ACTIONS.CUSTOMER_REACTIVATED,
  });

  revalidatePath("/app");
  revalidatePath("/app/clientes");
  revalidatePath(`/app/clientes/${id}`);
  await flash("Cliente reativado.");
  redirect(`/app/clientes/${id}`);
}

export type ImportResult =
  | { error: string }
  | { saved: boolean; created: number; ready: ImportRow[]; duplicates: number; invalid: { name: string; reason: string }[]; overLimit: number };

/** Telefones (11 últimos dígitos) de todos os clientes da empresa, em páginas de 1000. */
async function existingPhoneKeys(companyId: string): Promise<Set<string>> {
  const supabase = await createSessionClient();
  const keys = new Set<string>();
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await supabase.from("customers").select("phone, whatsapp").eq("company_id", companyId).order("id").range(from, from + 999);
    if (error) throw new Error("Falha ao ler os clientes.");
    for (const c of data ?? []) {
      for (const v of [c.phone, c.whatsapp]) if (phoneKey(v)) keys.add(phoneKey(v));
    }
    if ((data ?? []).length < 1000) break;
  }
  return keys;
}

/**
 * Importa clientes (contatos do celular ou planilha). `save=false` só mostra a prévia. A lista vinda do navegador
 * nunca é confiada: tudo é refeito aqui (limite, repetidos e as mesmas regras do cadastro).
 */
export async function importCustomersAction(rows: ImportRow[], save: boolean): Promise<ImportResult> {
  if (!Array.isArray(rows) || rows.length === 0) return { error: "Nenhum contato para importar." };
  if (rows.length > MAX_IMPORT * 5) return { error: "Lista grande demais." };

  const current = await getCurrentCompany();
  if (!current) return { error: "Nenhuma empresa encontrada para o usuário atual." };

  let plan: ImportPlan;
  try {
    plan = planImport(rows, await existingPhoneKeys(current.company.id));
  } catch {
    return { error: "Não foi possível conferir os clientes atuais. Tente novamente." };
  }

  // Mesmas regras do cadastro (limpeza de texto, e-mail, data).
  const ready: ImportRow[] = [];
  const parsedRows: NonNullable<ReturnType<typeof customerSchema.safeParse>["data"]>[] = [];
  const invalid = plan.invalid.map((i) => ({ name: i.row.name, reason: i.reason }));
  for (const row of plan.ready) {
    const parsed = customerSchema.safeParse({ name: row.name, phone: row.phone, email: row.email, birthDate: row.birthDate, status: "active" });
    if (parsed.success) {
      ready.push(row);
      parsedRows.push(parsed.data);
    } else invalid.push({ name: row.name, reason: parsed.error.issues[0]?.message ?? "dados inválidos" });
  }
  const summary = { duplicates: plan.duplicates.length, invalid: invalid.slice(0, 50), overLimit: plan.overLimit };
  if (!save || ready.length === 0) return { saved: false, created: 0, ready, ...summary };

  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("customers")
    .insert(parsedRows.map((c) => ({ company_id: current.company.id, name: c.name, phone: c.phone, email: c.email, birth_date: c.birthDate, status: "active" as const })))
    .select("id");
  if (error || !data?.length) return { error: "Não foi possível importar os clientes. Tente novamente." };

  const user = await getCurrentUser();
  await writeAuditLog(supabase, {
    companyId: current.company.id,
    actorUserId: user?.id ?? null,
    entityType: "customer",
    entityId: data[0]!.id,
    action: AUDIT_ACTIONS.CUSTOMER_CREATED,
    metadata: { imported: data.length },
  });

  revalidatePath("/app");
  revalidatePath("/app/clientes");
  return { saved: true, created: data.length, ready, ...summary };
}
