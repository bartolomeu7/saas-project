/**
 * Nomes dos módulos por ramo, em linguagem do dia a dia (ex.: "Orçamento de obra", "Funcionários e diárias"), com uma
 * linha dizendo o que se faz ali. Só troca o texto: o endereço, as permissões e o que a tela faz continuam os mesmos.
 * O ramo "generico" (e qualquer ramo desconhecido) mantém os nomes de sempre, sem dica.
 * Chave = fim do endereço (/app/<id>); "dashboard" é o início. Ramo novo = uma entrada em NICHE_NAMES.
 */
export interface ModuleName {
  label: string;
  hint: string;
}

type Names = Record<string, Partial<ModuleName>>;

/** Vale para todo ramo que não é o genérico; o ramo pode trocar qualquer um. */
const COMMON: Record<string, ModuleName> = {
  dashboard: { label: "Início", hint: "Como está o seu negócio hoje" },
  clientes: { label: "Clientes", hint: "Quem compra de você" },
  produtos: { label: "Produtos", hint: "O que você vende e o preço" },
  servicos: { label: "Serviços", hint: "Os serviços que você faz e o preço" },
  vendas: { label: "Vendas", hint: "Registre o que vendeu e receba" },
  orcamentos: { label: "Orçamentos", hint: "Monte o orçamento, imprima ou mande para o cliente" },
  pedidos: { label: "Pedidos online", hint: "Pedidos que chegam pelo seu catálogo na internet" },
  fidelidade: { label: "Fidelidade", hint: "Pontos para o cliente voltar" },
  rh: { label: "Funcionários", hint: "Quem trabalha com você, presença e pagamento" },
  estoque: { label: "Estoque", hint: "O que você tem guardado e o que está acabando" },
  compras: { label: "Compras", hint: "O que você pediu aos fornecedores" },
  caixa: { label: "Caixa", hint: "Dinheiro que entrou e saiu hoje, abrir e fechar o caixa" },
  fornecedores: { label: "Fornecedores", hint: "De quem você compra" },
  agenda: { label: "Agenda", hint: "Horários marcados com os clientes" },
  chat: { label: "Assistente de agenda", hint: "Marque horários conversando" },
  financeiro: { label: "Financeiro", hint: "Contas a pagar, a receber e despesas" },
  relatorios: { label: "Relatórios", hint: "Quanto entrou, quanto saiu e quanto sobrou" },
  equipe: { label: "Quem usa o sistema", hint: "Pessoas com login e os profissionais da agenda" },
  assinatura: { label: "Meu plano", hint: "Seu plano e os pagamentos do sistema" },
  configuracoes: { label: "Configurações", hint: "Dados da empresa e do sistema" },
};

// Lista própria da padaria (não dividida com lanchonete e açaí), para ela mudar sem arrastar os outros.
const PADARIA: Names = {
  produtos: { label: "Produtos do balcão", hint: "Pães, bolos, salgados e o preço de cada um" },
  estoque: { label: "Insumos e estoque", hint: "Farinha, recheios e o que está acabando" },
  orcamentos: { label: "Encomendas", hint: "Bolo e salgado sob encomenda: faça o orçamento e mande para o cliente" },
  caixa: { label: "Caixa e fechamento do dia", hint: "Dinheiro que entrou e saiu hoje, abrir e fechar o caixa" },
  compras: { label: "Compra de insumos", hint: "O que você pediu ao fornecedor e entra no estoque" },
  vendas: { label: "Vendas do balcão", hint: "Venda rápida no balcão, à vista ou fiado" },
};

// Lista própria do salão, barbearia e estética (ramo "estetica").
const SALAO: Names = {
  agenda: { hint: "Horários por profissional e o link para a cliente marcar" },
  clientes: { hint: "Ficha, histórico, pacotes e anamnese" },
  servicos: { label: "Serviços e preços", hint: "Os atendimentos que você faz e o preço de cada um" },
  equipe: { label: "Profissionais e acesso", hint: "Quem atende, dias e horários, e quem tem login" },
  rh: { label: "Funcionários e comissão", hint: "Quem trabalha com você, presença e quanto cada um ganhou" },
  vendas: { label: "Atendimentos", hint: "Comanda: fechar o atendimento e receber" },
  produtos: { label: "Produtos para vender", hint: "Xampu, creme e o que você revende" },
  estoque: { label: "Produtos de uso e estoque", hint: "Tinta, esmalte e o que está acabando" },
  caixa: { label: "Caixa do dia", hint: "Dinheiro que entrou e saiu hoje, abrir e fechar o caixa" },
  fidelidade: { hint: "Pontos para a cliente voltar" },
};

const CAIXA_DIA: ModuleName = { label: "Caixa e fechamento do dia", hint: "Dinheiro que entrou e saiu hoje, abrir e fechar o caixa" };

// Listas próprias do mercadinho e da loja de roupas. As dicas só prometem o que existe (sem grade, validade, crediário ou etiqueta).
const MERCADINHO: Names = {
  produtos: { label: "Produtos", hint: "O que você vende, o código de barras e o preço" },
  estoque: { label: "Estoque e reposição", hint: "O que tem na prateleira e o que precisa repor" },
  compras: { label: "Compra de mercadoria", hint: "O que você pediu ao fornecedor e entra no estoque" },
  vendas: { label: "Vendas do balcão", hint: "Venda rápida no balcão, à vista ou fiado (frente de caixa)" },
  fornecedores: { hint: "De quem você compra mercadoria" },
  caixa: CAIXA_DIA,
};

const LOJA_ROUPAS: Names = {
  produtos: { label: "Peças", hint: "As peças que você vende e o preço de cada uma" },
  estoque: { label: "Estoque de peças", hint: "O que tem na loja e o que está acabando" },
  compras: { label: "Compra de peças", hint: "O que você pediu ao fornecedor e entra no estoque" },
  vendas: { hint: "Venda na loja, à vista ou fiado" },
  fornecedores: { hint: "De quem você compra as peças" },
  clientes: { hint: "Quem compra na sua loja" },
  fidelidade: { hint: "Pontos para o cliente voltar à loja" },
  caixa: CAIXA_DIA,
};

// Lanchonete/pizzaria e açaí têm listas próprias, cada uma muda sem arrastar a outra.
const LANCHONETE: Names = {
  produtos: { label: "Cardápio", hint: "Lanches, pizzas, porções e o preço de cada item" },
  vendas: { label: "Pedidos do balcão", hint: "Pedido feito no balcão, à vista ou fiado" },
  estoque: { label: "Insumos e estoque", hint: "Pão, carne, queijo e o que está acabando" },
  compras: { label: "Compra de insumos", hint: "O que você pediu ao fornecedor e entra no estoque" },
  caixa: CAIXA_DIA,
};

const ACAI: Names = {
  produtos: { label: "Cardápio", hint: "Açaí, coberturas e o preço de cada item" },
  vendas: { label: "Pedidos do balcão", hint: "Pedido feito no balcão, à vista ou fiado" },
  estoque: { label: "Insumos e estoque", hint: "Açaí, frutas, coberturas e o que está acabando" },
  compras: { label: "Compra de insumos", hint: "O que você pediu ao fornecedor e entra no estoque" },
  caixa: CAIXA_DIA,
};

// Lava-rápido e estética automotiva têm listas separadas de propósito: cada um muda sem arrastar o outro.
const LAVA_RAPIDO: Names = {
  agenda: { label: "Agenda de lavagens", hint: "Horários marcados dos carros" },
  clientes: { label: "Clientes e carros", hint: "Quem leva o carro e a placa de cada um" },
  servicos: { label: "Serviços e preços", hint: "Lavagens, enceramentos e o preço de cada um" },
  vendas: { label: "Atendimentos", hint: "Carro atendido e quanto você recebeu" },
  rh: { label: "Funcionários e comissão", hint: "Quem lava, presença e quanto cada um ganhou" },
  estoque: { label: "Produtos de limpeza", hint: "Cera, shampoo e o que está acabando" },
  caixa: { label: "Caixa do dia", hint: "Dinheiro que entrou e saiu hoje" },
};

const ESTETICA_AUTOMOTIVA: Names = {
  agenda: { label: "Agenda de serviços", hint: "Horários marcados dos carros" },
  clientes: { label: "Clientes e carros", hint: "Quem leva o carro e a placa de cada um" },
  servicos: { label: "Serviços e preços", hint: "Polimentos, vitrificação e o preço de cada um" },
  vendas: { label: "Atendimentos", hint: "Carro atendido e quanto você recebeu" },
  orcamentos: { label: "Orçamentos de serviço", hint: "Proposta de polimento, vitrificação e proteção: imprima ou mande para o cliente" },
  rh: { label: "Funcionários e comissão", hint: "Quem trabalha nos carros, presença e quanto cada um ganhou" },
  estoque: { label: "Produtos e materiais", hint: "Polidores, vernizes e o que está acabando" },
  caixa: { label: "Caixa do dia", hint: "Dinheiro que entrou e saiu hoje" },
};

/** Palavras dentro das telas, por ramo. Só os ramos listados mudam; os demais seguem o tipo de empresa, como sempre. */
export interface NicheTexts {
  newSaleLabel: string;
  salesDescription: string;
  salesEmptyTitle: string;
  salesEmptyDescription: string;
  suggestedServiceCategories: string[];
  newQuoteLabel: string;
  quotesDescription: string;
  quotesEmptyTitle: string;
  quotesEmptyDescription: string;
  suggestedProductCategories: string[];
  /** Palavras do painel e do orçamento; sem valor, valem as de sempre (Vendas, Produtos, Produto). */
  salesName: string;
  productsName: string;
  productsCount: string;
  quoteProductType: string;
  /** Como o ramo chama o orçamento ("encomenda" na padaria); sem valor, "orçamento". */
  quoteNoun: string;
  /** Como se chama o item numa compra ("Insumo" na comida); sem valor, vale a palavra do produto do ramo. */
  purchaseItem: string;
  /** "cobrança" / "material" no singular, para botões e títulos. */
  saleNoun: string;
  productNoun: string;
  /** "peça" é feminina; "produto" e "material", masculinos (para "Nova peça", "Nenhuma peça"). */
  productFeminine: boolean;
  /** "atendimento" é masculino; "venda" e "cobrança", femininos (para "concluídos/concluídas"). */
  saleMasculine: boolean;
  /** Só do salão: exemplos do Assistente, serviço de amostra das mensagens e dica das preferências do cliente. */
  chatExamples: string[];
  exampleService: string;
  preferencesHint: string;
}

const CAR_TEXTS = {
  newSaleLabel: "Novo atendimento",
  salesDescription: "Acompanhe e registre os atendimentos da sua empresa.",
  salesEmptyTitle: "Você ainda não possui atendimentos.",
  salesEmptyDescription: "Registre seu primeiro atendimento para começar a acompanhar o desempenho da empresa.",
  salesName: "Atendimentos",
  saleNoun: "atendimento",
  saleMasculine: true,
};

const PEDIDO_TEXTS = {
  newSaleLabel: "Novo pedido",
  salesDescription: "Acompanhe e registre os pedidos do balcão da sua empresa.",
  salesEmptyTitle: "Você ainda não possui pedidos.",
  salesEmptyDescription: "Registre seu primeiro pedido para começar a acompanhar o desempenho da empresa.",
  salesName: "Pedidos",
  saleNoun: "pedido",
  saleMasculine: true,
};

const NICHE_TEXTS: Record<string, Partial<NicheTexts>> = {
  lanchonete: { ...PEDIDO_TEXTS, purchaseItem: "Insumo", suggestedProductCategories: ["Lanches", "Pizzas", "Porções", "Bebidas", "Sobremesas"] },
  acai: { ...PEDIDO_TEXTS, purchaseItem: "Insumo", suggestedProductCategories: ["Açaí", "Sorvetes", "Coberturas", "Bebidas"] },
  padaria: {
    newQuoteLabel: "Nova encomenda",
    quotesDescription: "Monte a encomenda, baixe o PDF e acompanhe se o cliente aprovou.",
    quotesEmptyTitle: "Nenhuma encomenda ainda.",
    quotesEmptyDescription: "Crie a primeira: escolha o cliente, adicione os itens e baixe o PDF para enviar.",
    quoteNoun: "encomenda",
    purchaseItem: "Insumo",
    suggestedProductCategories: ["Pães", "Bolos", "Salgados", "Bebidas"],
  },
  estetica: {
    ...CAR_TEXTS,
    suggestedServiceCategories: ["Corte", "Coloração", "Escova", "Manicure e pedicure", "Barba", "Estética facial", "Depilação"],
    suggestedProductCategories: ["Cabelo", "Unhas", "Barba", "Estética", "Consumíveis"],
    chatExamples: ["Agendar corte para a Maria amanhã às 14h", "Marcar coloração para a Ana na sexta às 10h"],
    exampleService: "Corte e escova",
    preferencesHint: "Ex.: tipo de cabelo, alergia, o que a cliente gosta.",
  },
  mercadinho: { suggestedProductCategories: ["Mercearia", "Bebidas", "Hortifruti", "Frios e laticínios", "Higiene e limpeza"] },
  loja_roupas: {
    suggestedProductCategories: ["Feminino", "Masculino", "Infantil", "Calçados", "Acessórios"],
    productsName: "Peças",
    productsCount: "peça(s)",
    quoteProductType: "Peça",
    productNoun: "peça",
    productFeminine: true,
  },
  construcao_civil: {
    newSaleLabel: "Nova cobrança",
    salesDescription: "Acompanhe os serviços feitos e quanto o cliente já pagou.",
    salesEmptyTitle: "Você ainda não possui cobranças.",
    salesEmptyDescription: "Registre o primeiro serviço feito para acompanhar quanto já recebeu e quanto falta.",
    newQuoteLabel: "Novo orçamento de obra",
    quotesDescription: "Monte o orçamento da obra, baixe o PDF e acompanhe se o cliente aprovou.",
    quotesEmptyTitle: "Nenhum orçamento de obra ainda.",
    quotesEmptyDescription: "Crie o primeiro: escolha o cliente, adicione os serviços e materiais e baixe o PDF para enviar.",
    suggestedServiceCategories: ["Pedreiro", "Elétrica", "Hidráulica", "Pintura", "Gesso", "Telhado", "Piso e revestimento"],
    suggestedProductCategories: ["Cimento e areia", "Tijolo e bloco", "Elétrica", "Hidráulica", "Tintas", "Ferragens"],
    salesName: "Cobranças",
    productsName: "Materiais",
    productsCount: "material(is)",
    quoteProductType: "Material",
    saleNoun: "cobrança",
    productNoun: "material",
  },
  lava_rapido: { ...CAR_TEXTS, suggestedServiceCategories: ["Lavagem", "Enceramento", "Higienização interna", "Polimento"] },
  estetica_automotiva: { ...CAR_TEXTS, suggestedServiceCategories: ["Polimento", "Vitrificação", "Higienização", "Proteção de pintura"] },
};

export function nicheTexts(niche: string | null | undefined): Partial<NicheTexts> {
  return (niche ? NICHE_TEXTS[niche] : undefined) ?? {};
}

const NICHE_NAMES: Record<string, Names> = {
  construcao_civil: {
    dashboard: { hint: "Como estão as suas obras hoje" },
    clientes: { hint: "Quem contratou você" },
    agenda: { hint: "Visitas e vistorias marcadas com os clientes" },
    fidelidade: { hint: "Pontos para o cliente voltar e indicar você" },
    orcamentos: { label: "Orçamento de obra", hint: "Faça o orçamento da obra, imprima ou mande para o cliente" },
    servicos: { label: "Meus serviços", hint: "Seus preços por m², por diária ou serviço fechado" },
    produtos: { label: "Materiais", hint: "Cimento, areia, tijolo e o preço de cada um" },
    estoque: { label: "Estoque de material", hint: "O que tem guardado e o que está acabando" },
    compras: { label: "Compra de material", hint: "O que você pediu na loja de material" },
    fornecedores: { label: "Lojas de material", hint: "De quem você compra material" },
    rh: { label: "Funcionários e diárias", hint: "Quem trabalha com você e quanto pagar" },
    vendas: { label: "Cobranças", hint: "Serviço feito e quanto você já recebeu" },
    caixa: { label: "Caixa do dia", hint: "Dinheiro que entrou e saiu hoje" },
    financeiro: { label: "Dinheiro", hint: "O que falta pagar e o que falta receber" },
    relatorios: { label: "Resultados", hint: "Quanto você ganhou e quanto gastou" },
    configuracoes: { label: "Ajustes", hint: "Dados da empresa e do sistema" },
  },
  lanchonete: LANCHONETE,
  acai: ACAI,
  padaria: PADARIA,
  mercadinho: MERCADINHO,
  lava_rapido: LAVA_RAPIDO,
  estetica_automotiva: ESTETICA_AUTOMOTIVA,
  loja_roupas: LOJA_ROUPAS,
  estetica: SALAO,
};

/** Palavras de venda e produto do ramo, no singular e no plural; sem palavra própria valem as de sempre. */
export function nouns(niche: string | null | undefined) {
  const t = nicheTexts(niche);
  return {
    /** "o" (atendimento) ou "a" (venda, cobrança): final das palavras que concordam com a venda. */
    g: t.saleMasculine ? "o" : "a",
    sale: t.saleNoun ?? "venda",
    sales: t.salesName?.toLowerCase() ?? "vendas",
    product: t.productNoun ?? "produto",
    products: t.productsName?.toLowerCase() ?? "produtos",
  };
}

/** Concordância da palavra do produto no ramo: "Nova peça", "Novo material", "Nenhuma peça". */
export function productGender(niche: string | null | undefined) {
  const f = nicheTexts(niche).productFeminine === true;
  return { f, art: f ? "a" : "o", newP: f ? "Nova" : "Novo", noneP: f ? "Nenhuma" : "Nenhum" };
}

/** Resultado de nouns(): as palavras de venda e produto do ramo. */
export type NicheNouns = ReturnType<typeof nouns>;

export const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Nome do item na compra: "Insumo", "Material", "Peça" ou "Produto". */
export const purchaseItemWord = (niche: string | null | undefined) => nicheTexts(niche).purchaseItem ?? cap(nouns(niche).product);

/** Palavra do orçamento no ramo: "orçamento/orçamentos" ou "encomenda/encomendas" (feminino). */
export function quoteWord(niche: string | null | undefined) {
  const noun = nicheTexts(niche).quoteNoun ?? "orçamento";
  return { noun, Noun: cap(noun), plural: `${noun}s`, Plural: `${cap(noun)}s`, a: noun === "orçamento" ? "o" : "a" };
}

/** Palavras da ficha do cliente (aba, indicadores e textos); só os ramos listados mudam. */
export interface CustomerWords {
  tab: string;
  count: string;
  last: string;
  plural: string;
  servicesNote: string | null;
}
const DEFAULT_CUSTOMER_WORDS: CustomerWords = { tab: "Compras", count: "Número de compras", last: "Última compra", plural: "compras", servicesNote: null };
const ATENDIMENTO_WORDS: CustomerWords = { tab: "Atendimentos", count: "Número de atendimentos", last: "Último atendimento", plural: "atendimentos", servicesNote: "Os atendimentos feitos para este cliente ficam na aba Atendimentos." };
const CUSTOMER_WORDS: Record<string, CustomerWords> = {
  estetica: ATENDIMENTO_WORDS,
  lava_rapido: ATENDIMENTO_WORDS,
  estetica_automotiva: ATENDIMENTO_WORDS,
  construcao_civil: { tab: "Cobranças", count: "Número de cobranças", last: "Última cobrança", plural: "cobranças", servicesNote: "Os serviços feitos para este cliente ficam na aba Cobranças." },
};
export function customerWords(niche: string | null | undefined): CustomerWords {
  return (niche ? CUSTOMER_WORDS[niche] : undefined) ?? DEFAULT_CUSTOMER_WORDS;
}

/** Nome que o próprio ramo deu ao módulo (não vale o nome comum a todos os ramos); sem ele, quem chama usa o título de sempre. */
export function ownModuleLabel(niche: string | null | undefined, href: string): string | undefined {
  const id = href === "/app" ? "dashboard" : (href.replace(/^\/app\//, "").split("/")[0] ?? "");
  return (niche ? NICHE_NAMES[niche] : undefined)?.[id]?.label;
}

/** Nome e dica do módulo no ramo; `fallback` é o nome de sempre do menu. Ramo genérico/desconhecido: só o `fallback`. */
export function moduleName(niche: string | null | undefined, href: string, fallback: string): { label: string; hint?: string } {
  const names = niche ? NICHE_NAMES[niche] : undefined;
  if (!names) return { label: fallback };
  const id = href === "/app" ? "dashboard" : (href.replace(/^\/app\//, "").split("/")[0] ?? "");
  const common = COMMON[id];
  return { label: names[id]?.label ?? common?.label ?? fallback, hint: names[id]?.hint ?? common?.hint };
}
