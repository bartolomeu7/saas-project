/**
 * Perfis por ramo de atividade (onboarding fase 1). Um ramo novo é só uma entrada aqui; o banco guarda o slug e quem
 * não está na lista cai no "generico". Os ids de módulo são o fim do endereço (/app/<id>), os mesmos do menu.
 * Nada é escondido por ramo: muda só o texto, a ordem dos atalhos e o destaque.
 */
import type { BusinessType } from "@/types/company";

export const BUSINESS_REGIMES = [
  { value: "mei", label: "MEI", description: "Microempreendedor individual" },
  { value: "me", label: "ME (Microempresa)", description: "Microempresa" },
  { value: "epp", label: "EPP", description: "Empresa de pequeno porte" },
  { value: "cnpj_tecnico", label: "CNPJ técnico / Autônomo", description: "Trabalho por conta própria" },
  { value: "outro", label: "Outro / Ainda não sei", description: "Você pode mudar depois" },
] as const;

export interface NicheProfile {
  slug: string;
  name: string;
  description: string;
  recommended_modules: string[];
  /** Vazio = o texto padrão do painel. */
  welcome_title: string;
  welcome_subtitle: string;
  shortcut_order: string[];
}

export const GENERIC_NICHE: NicheProfile = {
  slug: "generico",
  name: "Outro / Genérico",
  description: "Qualquer outro tipo de negócio",
  recommended_modules: [],
  welcome_title: "",
  welcome_subtitle: "",
  shortcut_order: ["clientes", "produtos", "vendas", "servicos", "orcamentos"],
};

export const NICHES: NicheProfile[] = [
  {
    slug: "lanchonete",
    name: "Lanchonete / Hamburgueria",
    description: "Lanches, porções e bebidas",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras"],
    welcome_title: "Sua lanchonete hoje.",
    welcome_subtitle: "Registre os pedidos, cuide do estoque e feche o caixa sem aperto.",
    shortcut_order: ["vendas", "caixa", "produtos", "estoque", "compras", "clientes", "fidelidade", "financeiro"],
  },
  {
    slug: "acai",
    name: "Açaí / Sobremesas",
    description: "Açaí, sorvetes e doces",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "fidelidade"],
    welcome_title: "Seu açaí hoje.",
    welcome_subtitle: "Venda rápido, controle os insumos e traga o cliente de volta.",
    shortcut_order: ["vendas", "caixa", "produtos", "fidelidade", "estoque", "clientes", "compras", "financeiro"],
  },
  {
    slug: "padaria",
    name: "Padaria",
    description: "Pães, confeitaria e balcão",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores"],
    welcome_title: "Sua padaria hoje.",
    welcome_subtitle: "Balcão, caixa e reposição no mesmo lugar.",
    shortcut_order: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores", "clientes", "financeiro"],
  },
  {
    slug: "mercadinho",
    name: "Mercadinho / Minimercado",
    description: "Mercearia e conveniência",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores"],
    welcome_title: "Seu mercadinho hoje.",
    welcome_subtitle: "Acompanhe o que sai, o que falta e o que precisa comprar.",
    shortcut_order: ["vendas", "estoque", "produtos", "compras", "fornecedores", "caixa", "financeiro", "relatorios"],
  },
  {
    slug: "loja_roupas",
    name: "Loja de Roupas",
    description: "Moda, calçados e acessórios",
    recommended_modules: ["vendas", "produtos", "estoque", "clientes", "fidelidade"],
    welcome_title: "Sua loja hoje.",
    welcome_subtitle: "Peças em estoque, clientes e vendas na palma da mão.",
    shortcut_order: ["vendas", "produtos", "estoque", "clientes", "fidelidade", "caixa", "compras", "financeiro"],
  },
  {
    slug: "estetica",
    name: "Estética / Salão",
    description: "Beleza, cabelo e bem-estar",
    recommended_modules: ["agenda", "clientes", "servicos", "vendas", "fidelidade"],
    welcome_title: "Seu salão hoje.",
    welcome_subtitle: "Agenda cheia, clientes lembrados e atendimento registrado.",
    shortcut_order: ["agenda", "clientes", "servicos", "vendas", "chat", "fidelidade", "caixa", "orcamentos"],
  },
  {
    slug: "lava_rapido",
    name: "Lava-rápido / Automotiva",
    description: "Lavagem, estética automotiva e serviços",
    recommended_modules: ["agenda", "servicos", "clientes", "vendas", "caixa"],
    welcome_title: "Seu lava-rápido hoje.",
    welcome_subtitle: "Organize a fila, os serviços e o caixa do dia.",
    shortcut_order: ["agenda", "servicos", "clientes", "vendas", "caixa", "orcamentos", "fidelidade", "financeiro"],
  },
  GENERIC_NICHE,
];

export function isNicheSlug(slug: string): boolean {
  return NICHES.some((niche) => niche.slug === slug);
}

export function getNicheProfile(slug: string | null | undefined): NicheProfile {
  return NICHES.find((niche) => niche.slug === slug) ?? GENERIC_NICHE;
}

/** Ramo já marcado na segunda tela a partir do segmento escolhido ao criar a empresa; sem correspondência, nenhum. */
export function nicheFromBusinessType(businessType: BusinessType): string | null {
  const map: Partial<Record<BusinessType, string>> = {
    snack_bar: "lanchonete",
    bakery: "padaria",
    grocery: "mercadinho",
    beauty_salon: "estetica",
    car_wash: "lava_rapido",
    automotive_detailing: "lava_rapido",
  };
  return map[businessType] ?? null;
}

/** Ordena pela ordem do ramo; o que não está nela fica no fim, na ordem original. */
export function sortByShortcuts<T>(items: T[], moduleOf: (item: T) => string, order: string[]): T[] {
  const rank = (item: T) => {
    const i = order.indexOf(moduleOf(item));
    return i < 0 ? order.length : i;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** Enquanto não concluir: sem o tipo de empresa volta à primeira tela, com ele vai para a segunda (retomada). */
export function onboardingStepPath(company: { business_regime?: string | null }): string {
  return !company.business_regime || company.business_regime === "nao_informado" ? "/onboarding/tipo-empresa" : "/onboarding/ramo";
}
