/**
 * Tipos de domínio relacionados a empresa (tenant) e ao vínculo
 * usuário↔empresa. Espelham exatamente os enums e tabelas criados em
 * supabase/migrations/002_create_companies_customers.sql.
 */

/** Espelha o enum public.business_type. */
export type BusinessType =
  | "bakery"
  | "car_wash"
  | "automotive_detailing"
  | "grocery"
  | "restaurant"
  | "snack_bar"
  | "beauty_salon"
  | "workshop"
  | "service_provider"
  | "other";

/** Espelha o enum public.company_status. */
export type CompanyStatus = "active" | "inactive";

/** Espelha o enum public.company_role. */
export type CompanyRole = "owner" | "admin" | "employee";

/** Espelha a tabela public.companies. */
export interface Company {
  id: string;
  name: string;
  business_type: BusinessType;
  status: CompanyStatus;
  created_at: string;
  updated_at: string;
  /** Dados cadastrais (Orçamento, Fase 0): todos opcionais. */
  legal_name?: string | null;
  document?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  website?: string | null;
  postal_code?: string | null;
  address?: string | null;
  address_number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  /** Onboarding por ramo (fase 1). Ausentes só se a migração ainda não rodou. */
  business_regime?: string | null;
  niche?: string | null;
  niche_custom?: string | null;
  onboarding_completed?: boolean | null;
  /** Módulos escondidos pela empresa (ids de /app/<id>). */
  disabled_modules?: string[];
}

/** Espelha a tabela public.company_members. */
export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string;
  role: CompanyRole;
  created_at: string;
}

/**
 * Resultado combinado usado pela aplicação: a empresa atual do usuário
 * autenticado, junto com a role que ele tem nela.
 */
export interface CurrentCompany {
  company: Company;
  role: CompanyRole;
}

/** Rótulos legíveis para exibição na UI. */
export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  bakery: "Padaria",
  car_wash: "Lava-rápido",
  automotive_detailing: "Estética automotiva",
  grocery: "Mercadinho",
  restaurant: "Restaurante",
  snack_bar: "Lanchonete",
  beauty_salon: "Salão de beleza",
  workshop: "Oficina",
  service_provider: "Prestador de serviços",
  other: "Outro",
};
