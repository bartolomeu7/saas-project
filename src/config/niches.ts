/**
 * Perfis por ramo de atividade (onboarding fase 1). Um ramo novo é só uma entrada aqui; o banco guarda o slug e quem
 * não está na lista cai no "generico". Os ids de módulo são o fim do endereço (/app/<id>), os mesmos do menu.
 * O ramo define o texto, a ordem dos atalhos e quais módulos vêm ligados; a empresa pode mudar a escolha. Desligar só
 * esconde (menu, busca e painel): o endereço continua abrindo e nada é apagado.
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
  /** Essenciais para o ramo (selo no painel). */
  recommended_modules: string[];
  /** Também vêm ligados no ramo. */
  extra_modules: string[];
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
  extra_modules: [],
  welcome_title: "",
  welcome_subtitle: "",
  shortcut_order: ["clientes", "produtos", "vendas", "servicos", "orcamentos"],
};

export const NICHES: NicheProfile[] = [
  {
    slug: "construcao_civil",
    name: "Construção civil / Obras",
    description: "Pedreiro, mestre de obras, reformas e construtoras",
    recommended_modules: ["orcamentos", "servicos", "vendas", "compras", "rh"],
    extra_modules: ["produtos", "fornecedores", "estoque", "caixa"],
    welcome_title: "Suas obras hoje.",
    welcome_subtitle: "Orçamento, material e pagamento da turma no mesmo lugar.",
    shortcut_order: ["orcamentos", "clientes", "servicos", "vendas", "compras", "rh", "financeiro", "produtos"],
  },
  {
    slug: "lanchonete",
    name: "Lanchonete / Pizzaria / Hamburgueria",
    description: "Lanches, pizzas, porções e bebidas",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras"],
    extra_modules: ["fornecedores", "fidelidade", "rh"],
    welcome_title: "Sua lanchonete hoje.",
    welcome_subtitle: "Registre os pedidos, cuide do estoque e feche o caixa sem aperto.",
    shortcut_order: ["vendas", "caixa", "produtos", "estoque", "compras", "clientes", "fidelidade", "financeiro"],
  },
  {
    slug: "acai",
    name: "Açaí / Sobremesas",
    description: "Açaí, sorvetes e doces",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "fidelidade"],
    extra_modules: ["compras", "fornecedores", "rh"],
    welcome_title: "Seu açaí hoje.",
    welcome_subtitle: "Venda rápido, controle os insumos e traga o cliente de volta.",
    shortcut_order: ["vendas", "caixa", "produtos", "fidelidade", "estoque", "clientes", "compras", "financeiro"],
  },
  {
    slug: "padaria",
    name: "Padaria",
    description: "Pães, confeitaria e balcão",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores"],
    extra_modules: ["orcamentos", "fidelidade", "rh"],
    welcome_title: "Sua padaria hoje.",
    welcome_subtitle: "Balcão, caixa e reposição no mesmo lugar.",
    shortcut_order: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores", "clientes", "financeiro"],
  },
  {
    slug: "mercadinho",
    name: "Mercadinho / Minimercado",
    description: "Mercearia e conveniência",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "compras", "fornecedores"],
    extra_modules: ["fidelidade", "rh"],
    welcome_title: "Seu mercadinho hoje.",
    welcome_subtitle: "Acompanhe o que sai, o que falta e o que precisa comprar.",
    shortcut_order: ["vendas", "estoque", "produtos", "compras", "fornecedores", "caixa", "financeiro", "relatorios"],
  },
  {
    slug: "loja_roupas",
    name: "Loja de Roupas",
    description: "Moda, calçados e acessórios",
    recommended_modules: ["vendas", "caixa", "produtos", "estoque", "clientes", "fidelidade"],
    extra_modules: ["compras", "fornecedores", "rh"],
    welcome_title: "Sua loja hoje.",
    welcome_subtitle: "Peças em estoque, clientes e vendas na palma da mão.",
    shortcut_order: ["vendas", "produtos", "estoque", "clientes", "fidelidade", "caixa", "compras", "financeiro"],
  },
  {
    slug: "estetica",
    name: "Salão / Barbearia / Estética",
    description: "Beleza, cabelo e bem-estar",
    recommended_modules: ["agenda", "clientes", "servicos", "vendas", "fidelidade"],
    extra_modules: ["chat", "caixa", "produtos", "estoque", "rh"],
    welcome_title: "Seu salão hoje.",
    welcome_subtitle: "Agenda cheia, clientes lembrados e atendimento registrado.",
    shortcut_order: ["agenda", "clientes", "servicos", "vendas", "chat", "fidelidade", "caixa", "orcamentos"],
  },
  {
    slug: "lava_rapido",
    name: "Lava-rápido",
    description: "Lavagem de carros e motos",
    recommended_modules: ["agenda", "servicos", "clientes", "vendas", "caixa"],
    extra_modules: ["chat", "produtos", "estoque", "fidelidade", "rh"],
    welcome_title: "Seu lava-rápido hoje.",
    welcome_subtitle: "Organize a agenda, os serviços e o caixa do dia.",
    shortcut_order: ["agenda", "servicos", "clientes", "vendas", "caixa", "orcamentos", "fidelidade", "financeiro"],
  },
  {
    slug: "estetica_automotiva",
    name: "Estética automotiva",
    description: "Polimento, higienização e proteção",
    recommended_modules: ["agenda", "servicos", "clientes", "orcamentos", "vendas", "caixa"],
    extra_modules: ["chat", "produtos", "estoque", "compras", "fornecedores", "fidelidade", "rh"],
    welcome_title: "Sua estética automotiva hoje.",
    welcome_subtitle: "Orçamentos, agenda e serviços no mesmo lugar.",
    shortcut_order: ["agenda", "orcamentos", "servicos", "clientes", "vendas", "caixa", "estoque", "financeiro"],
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
    automotive_detailing: "estetica_automotiva",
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

export interface OptionalModule {
  id: string;
  label: string;
  description: string;
  /** Ligar este liga também estes. */
  requires: string[];
}

/** Os que a empresa pode desligar. Dashboard, Clientes, Vendas, Financeiro, Relatórios, Equipe, Assinatura e Configurações ficam sempre. */
export const OPTIONAL_MODULES: OptionalModule[] = [
  { id: "produtos", label: "Produtos", description: "Cadastro, preços e código de barras", requires: [] },
  { id: "estoque", label: "Estoque", description: "Saldo, mínimo e ajustes", requires: ["produtos"] },
  { id: "fornecedores", label: "Fornecedores", description: "De quem você compra", requires: [] },
  { id: "compras", label: "Compras", description: "Pedidos e entrada de mercadoria", requires: ["produtos", "fornecedores"] },
  { id: "caixa", label: "Caixa", description: "Abertura, sangria e fechamento do dia", requires: [] },
  { id: "servicos", label: "Serviços", description: "Tabela de serviços e pacotes", requires: [] },
  { id: "agenda", label: "Agenda", description: "Horários, agendamento online e fichas", requires: ["servicos"] },
  { id: "chat", label: "Assistente de agenda", description: "Marcar horários conversando", requires: ["agenda"] },
  { id: "orcamentos", label: "Orçamentos", description: "Propostas e encomendas", requires: [] },
  { id: "fidelidade", label: "Fidelidade", description: "Pontos para o cliente voltar", requires: [] },
  { id: "rh", label: "RH", description: "Funcionários, presença e pagamentos", requires: [] },
];

/** Ligados por padrão no ramo; o genérico liga todos. */
export function defaultModules(niche: NicheProfile): string[] {
  const ids = OPTIONAL_MODULES.map((module) => module.id);
  if (niche.slug === GENERIC_NICHE.slug) return ids;
  return ids.filter((id) => niche.recommended_modules.includes(id) || niche.extra_modules.includes(id));
}

/** Do que foi marcado para o que o banco guarda (desligados), já com as dependências ligadas. */
export function disabledModules(chosen: string[]): string[] {
  const on = new Set<string>();
  const add = (id: string) => {
    const found = OPTIONAL_MODULES.find((module) => module.id === id);
    if (!found || on.has(id)) return;
    on.add(id);
    found.requires.forEach(add);
  };
  chosen.forEach(add);
  return OPTIONAL_MODULES.filter((module) => !on.has(module.id)).map((module) => module.id);
}

/** Clique numa caixa: marcar liga o que o módulo precisa; desmarcar desliga quem depende dele. */
export function toggleModule(on: string[], id: string, checked: boolean): string[] {
  const withRequired = (ids: string[]) => {
    const off = disabledModules(ids);
    return OPTIONAL_MODULES.map((module) => module.id).filter((other) => !off.includes(other));
  };
  return checked ? withRequired([...on, id]) : on.filter((other) => !withRequired([other]).includes(id));
}

/** Abas da ficha do cliente que dependem de módulo: sem o módulo ligado, a aba some (e o link direto cai no Resumo). */
export function hiddenCustomerTabs(disabled: string[] | null | undefined): string[] {
  const off = new Set(disabled ?? []);
  return [
    ...(off.has("servicos") ? ["pacotes", "servicos"] : []),
    ...(off.has("agenda") ? ["anamnese"] : []),
    ...(off.has("fidelidade") ? ["fidelidade"] : []),
  ];
}

/** Ramos que guardam placa e modelo na ficha do cliente; o segmento da empresa vale para quem não escolheu ramo. */
export function usesVehicles(company: { niche?: string | null; business_type: BusinessType }): boolean {
  return (
    ["lava_rapido", "estetica_automotiva"].includes(company.niche ?? "") ||
    ["car_wash", "automotive_detailing"].includes(company.business_type)
  );
}
