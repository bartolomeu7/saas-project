/**
 * Conteúdo do blog (/blog e /blog/[slug]).
 *
 * Para publicar um artigo novo: acrescente um objeto no INÍCIO de POSTS (o primeiro é o mais recente) e rode os testes.
 * Nada mais precisa mudar: a lista, as categorias, a home, o rodapé, o sitemap e a página do artigo leem este arquivo.
 *
 * Regras de redação (conferidas em tests/unit/blog.test.mjs):
 *  - só o que o Prime Ges faz hoje; nota fiscal só como negação; sem número de cliente ou promessa de resultado;
 *  - preço escrito só no artigo "quanto custa" (se um plano mudar, atualize blog-erp-preco.ts e a imagem custo-1);
 *  - links dentro do texto: [texto](/caminho), só para páginas do próprio site;
 *  - o artigo termina com o botão do teste grátis (montado pela página, não escrito aqui).
 */

import { parseMarkdown, type BlogBlock } from "../lib/blog/markdown.ts";
import { AUTOMOTIVA_MD } from "./blog-automotiva.ts";
import { CARDAPIO_MD } from "./blog-cardapio.ts";
import { DORES_MEI_MD } from "./blog-dores-mei.ts";
import { ERP_MD } from "./blog-erp.ts";
import { ERP_MEI_MD } from "./blog-erp-mei.ts";
import { ERP_PRECO_MD } from "./blog-erp-preco.ts";
import { ERP_VALE_A_PENA_MD } from "./blog-erp-vale-a-pena.ts";
import { FLUXO_CAIXA_MD } from "./blog-fluxo-caixa.ts";
import { LEMBRETE_MD } from "./blog-lembrete.ts";
import { OBRA_MD } from "./blog-obra.ts";
import { ROUPAS_MD } from "./blog-roupas.ts";
import { PRECO_DE_VENDA_MD } from "./blog-preco-de-venda.ts";
import { REFORMA_MD } from "./blog-reforma.ts";
import { SALAO_MD } from "./blog-salao.ts";

export type { BlogBlock };

export interface BlogCategory {
  slug: string;
  name: string;
}

export const BLOG_CATEGORIES: BlogCategory[] = [
  { slug: "estoque", name: "Estoque" },
  { slug: "caixa", name: "Caixa" },
  { slug: "orcamentos", name: "Orçamentos" },
  { slug: "agenda", name: "Agenda" },
  { slug: "gestao", name: "Gestão" },
];

/** Imagem do artigo (1200 x 675). A primeira é a de destaque. */
export interface BlogImage {
  src: string;
  alt: string;
  caption?: string;
}

export interface BlogPost {
  slug: string;
  /** Slug de uma categoria de BLOG_CATEGORIES. */
  category: string;
  /** Título do artigo (H1) e do card. */
  title: string;
  /** Título da aba e do Google (o layout acrescenta " | Prime Ges"). */
  metaTitle: string;
  /** Resumo curto do card: até 140 caracteres. */
  summary: string;
  /** Meta description: 110 a 170 caracteres. */
  description: string;
  /** AAAA-MM-DD. */
  publishedAt: string;
  /** Descrição da imagem de destaque (alt text). */
  coverAlt: string;
  /** Imagens do artigo (a primeira é a de destaque). Sem elas, a capa usa o ícone da categoria. */
  images?: BlogImage[];
  /** "Resumo rápido" no topo do artigo. */
  highlights?: string[];
  /** AAAA-MM-DD da última revisão, quando difere da publicação. */
  updatedAt?: string;
  body: BlogBlock[];
  /** Slugs de outros artigos. */
  related: string[];
}

export const blogPath = (slug: string) => `/blog/${slug}`;
export const getPost = (slug: string) => POSTS.find((post) => post.slug === slug);

/** Até 3 artigos para "Continue lendo": primeiro os indicados, depois os da mesma categoria, depois os mais recentes. */
export function relatedPosts(post: BlogPost, all: BlogPost[] = POSTS): BlogPost[] {
  const others = all.filter((other) => other.slug !== post.slug);
  const byDate = (a: BlogPost, b: BlogPost) => b.publishedAt.localeCompare(a.publishedAt);
  const picked = [
    ...post.related.flatMap((slug) => others.find((other) => other.slug === slug) ?? []),
    ...others.filter((other) => other.category === post.category).sort(byDate),
    ...[...others].sort(byDate),
  ];
  return [...new Set(picked)].slice(0, 3);
}
export const getCategory = (slug: string | undefined) => BLOG_CATEGORIES.find((category) => category.slug === slug);
/** Os mais recentes primeiro (em empate de data, vale a ordem da lista). */
export const latestPosts = (count?: number) => [...POSTS].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, count);

/** Separa um texto com [rótulo](/caminho) em pedaços de texto e de link. */
export function splitLinks(text: string): ({ text: string } | { text: string; href: string })[] {
  const parts: ({ text: string } | { text: string; href: string })[] = [];
  let last = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\((\/[^)\s]*)\)/g)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[1]!, href: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export const POSTS: BlogPost[] = [
  {
    slug: "sistema-para-loja-de-roupas",
    category: "estoque",
    title: "Sistema para loja de roupas: estoque, vendas e clientes sem caderno",
    metaTitle: "Sistema para loja de roupas",
    summary: "O que um sistema para loja de roupas precisa controlar: peças, estoque, margem, fiado, clientes e catálogo online.",
    description:
      "Sistema para loja de roupas: cadastro de peças com custo, estoque com alerta, venda à vista ou fiado, fidelidade e catálogo online. Veja o que não faz.",
    publishedAt: "2026-12-31",
    coverAlt: "Lista de peças de uma loja de roupas com preço, custo e estoque, e duas peças com estoque baixo",
    images: [
      { src: "/blog/roupas-1.png", alt: "Lista de peças de uma loja de roupas com preço, custo e estoque, e duas peças com estoque baixo" },
      { src: "/blog/roupas-2.png", alt: "Três camisetas com tamanho e cor diferentes, cada uma cadastrada como uma peça com o seu estoque", caption: "Sem grade de tamanho e cor: cada combinação é uma peça." },
      { src: "/blog/roupas-3.png", alt: "Custo, preço de venda e margem de uma peça de roupa, com a margem de dez peças vendidas", caption: "Exemplo: custo 40, preço 90 e margem de 50 por peça." },
    ],
    highlights: [
      "Um sistema para loja de roupas liga a peça ao estoque, à venda e ao cliente, com custo para ver a margem de cada item.",
      "O Prime Ges não tem grade de tamanho e cor: cada tamanho e cor é cadastrado como uma peça separada, com um padrão de nome.",
      "A venda aceita fiado por pagamento parcial, e o estoque baixa sozinho; cancelar a venda devolve a peça, sem fluxo de troca.",
      "O Prime Ges não emite nota fiscal, não imprime etiquetas e o catálogo online não cobra a cliente pela internet.",
    ],
    body: parseMarkdown(ROUPAS_MD),
    related: ["como-fazer-inventario-de-estoque", "como-calcular-o-preco-de-venda", "fechamento-de-caixa-passo-a-passo"],
  },
  {
    slug: "sistema-para-estetica-automotiva-e-lava-rapido",
    category: "orcamentos",
    title: "Sistema para estética automotiva e lava-rápido: orçamento, agenda e ficha do carro",
    metaTitle: "Sistema para estética automotiva e lava-rápido",
    summary: "O que um sistema para estética automotiva e lava-rápido precisa ter: orçamento, agenda, ficha do carro, pacotes e caixa.",
    description:
      "Sistema para estética automotiva e lava-rápido: orçamento em PDF, agenda por profissional, placa e modelo do cliente, pacotes de lavagem e caixa.",
    publishedAt: "2026-12-31",
    coverAlt: "Agenda do dia de três profissionais de uma estética automotiva, com lavagens, polimentos e vitrificação",
    images: [
      { src: "/blog/automotiva-1.png", alt: "Agenda do dia de três profissionais de uma estética automotiva, com lavagens, polimentos e vitrificação" },
      { src: "/blog/automotiva-2.png", alt: "Orçamento de serviço de exemplo com polimento, vitrificação e higienização somando o total", caption: "Orçamento em PDF, com a situação enviado, aprovado ou recusado." },
      { src: "/blog/automotiva-3.png", alt: "Pacote de quatro lavagens comparado ao preço das lavagens avulsas, com a economia do cliente", caption: "Exemplo: o cliente paga menos por lavagem no pacote, e você recebe adiantado." },
    ],
    highlights: [
      "Um sistema para estética automotiva e lava-rápido junta orçamento, agenda por profissional, ficha do carro e caixa.",
      "A ficha do cliente guarda a placa e o modelo de cada carro, com busca pela placa; eles não aparecem na agenda nem na venda.",
      "Pacotes de lavagem e pontos de fidelidade ajudam o cliente a voltar, e o agendamento online só reserva depois da sua aprovação.",
      "O Prime Ges não emite nota fiscal, não cobra sinal pela internet e não tem checklist de vistoria nem ordem de serviço.",
    ],
    body: parseMarkdown(AUTOMOTIVA_MD),
    related: ["como-montar-orcamento-que-o-cliente-aprova", "como-organizar-a-agenda-do-seu-negocio", "sistema-para-salao-de-beleza-e-barbearia"],
  },
  {
    slug: "cardapio-online-para-lanchonete-e-delivery",
    category: "gestao",
    title: "Cardápio online para lanchonete e delivery: como montar e receber pedidos",
    metaTitle: "Cardápio online para lanchonete e delivery: como montar",
    summary: "Como montar um cardápio online para lanchonete e delivery: adicionais, taxa de entrega, pedidos por etapas e o que o sistema não faz.",
    description:
      "Cardápio online para lanchonete e delivery: o que ele precisa ter, como montar o seu, receber pedidos por etapas e o que o sistema não faz.",
    publishedAt: "2026-12-31",
    coverAlt: "Cardápio online no celular de uma lanchonete, com seções, produtos, adicionais e carrinho",
    images: [
      { src: "/blog/cardapio-1.png", alt: "Cardápio online no celular de uma lanchonete, com seções, produtos, adicionais e carrinho" },
      { src: "/blog/cardapio-2.png", alt: "Pedido de exemplo com dois hambúrgueres, adicional de bacon, batata e taxa de entrega somando o total", caption: "O total do pedido: itens, adicional e taxa de entrega." },
      { src: "/blog/cardapio-3.png", alt: "Etapas do pedido online: novo, visto, em produção, pronto, saiu para entrega e concluído", caption: "Você avança uma etapa de cada vez, e avisar o cliente é decisão sua." },
    ],
    highlights: [
      "O cardápio online é um link com os seus produtos, adicionais e observação em cada item, para o pedido chegar completo.",
      "A taxa de entrega pode ser fixa ou por bairro, e o pedido mínimo e o horário aparecem antes de o cliente pedir.",
      "Cada pedido passa por seis etapas, com alerta de pedido novo; avisar o cliente abre o WhatsApp e você decide enviar.",
      "O Prime Ges não cobra o cliente pela internet, não faz entregas e não emite nota fiscal.",
    ],
    body: parseMarkdown(CARDAPIO_MD),
    related: ["fechamento-de-caixa-passo-a-passo", "como-fazer-inventario-de-estoque", "como-calcular-o-preco-de-venda"],
  },
  {
    slug: "controle-financeiro-de-obra-e-reforma",
    category: "gestao",
    title: "Controle financeiro de obra e reforma: orçamento, material e pagamento da turma",
    metaTitle: "Controle financeiro de obra e reforma: como fazer",
    summary: "Como controlar o dinheiro de uma obra pequena ou reforma: orçamento, preço, recebimento em etapas, material e diárias da turma.",
    description:
      "Controle financeiro de obra e reforma: como montar o orçamento, chegar ao preço, receber em etapas e controlar o material e as diárias da turma.",
    publishedAt: "2026-12-31",
    coverAlt: "Do custo direto de uma reforma ao preço de venda, passando pelos imprevistos e pela margem de 20%",
    images: [
      { src: "/blog/obra-1.png", alt: "Do custo direto de uma reforma ao preço de venda, passando pelos imprevistos e pela margem de 20%" },
      { src: "/blog/obra-2.png", alt: "Recebimento de uma obra em três etapas: entrada de 40%, meio da obra com 30% e entrega com 30%", caption: "A entrada de 40% quase cobre o material." },
      { src: "/blog/obra-3.png", alt: "Fluxo da compra de material: pedido, recebimento, entrada no estoque e conta a pagar", caption: "Cada recebimento de material entra no estoque e gera a conta a pagar." },
    ],
    highlights: [
      "O orçamento de obra separa mão de obra, material, imprevistos e margem, e sai em PDF para o cliente.",
      "A margem entra no preço por divisão: somar a porcentagem ao custo deixa o lucro menor do que o planejado.",
      "O Prime Ges registra a cobrança com saldo, a compra de material e as diárias da turma.",
      "Ele não faz medição nem cronograma, não separa o resultado por obra e não emite nota fiscal.",
    ],
    body: parseMarkdown(OBRA_MD),
    related: ["como-montar-orcamento-que-o-cliente-aprova", "como-calcular-o-preco-de-venda", "como-fazer-fluxo-de-caixa-em-7-passos"],
  },
  {
    slug: "reforma-tributaria-mei-e-pequenas-empresas",
    category: "gestao",
    title: "Reforma Tributária 2026: como o MEI e as pequenas empresas serão afetados",
    metaTitle: "Reforma Tributária 2026: MEI e pequenas empresas",
    summary: "O que muda para MEI e pequenas empresas a partir de 2027, em palavras simples, e como se organizar desde já.",
    description:
      "Reforma tributária para MEI e pequenas empresas: o que muda a partir de 2027, o que fazer agora e como organizar vendas e caixa para errar menos na mudança.",
    publishedAt: "2026-12-16",
    updatedAt: "2026-12-24",
    coverAlt: "Cinco tributos antigos dando lugar a CBS, IBS e Imposto Seletivo",
    images: [
      { src: "/blog/reforma-1.png", alt: "Cinco tributos antigos dando lugar a CBS, IBS e Imposto Seletivo" },
      { src: "/blog/reforma-2.png", alt: "Linha do tempo da reforma tributária: teste em 2026, CBS em 2027, transição do IBS de 2029 a 2032 e modelo completo em 2033", caption: "A mudança é gradual, mas 1º de janeiro de 2027 pede atenção." },
      { src: "/blog/reforma-3.png", alt: "Lista de preparação para a reforma tributária: cadastro, vendas, compras, dinheiro separado, emissor e contador", caption: "O que dá para organizar antes de janeiro." },
    ],
    highlights: [
      "CBS e IBS substituem aos poucos PIS, Cofins, IPI, ICMS e ISS, até 2033.",
      "O MEI continua com valor fixo mensal, mas a rotina de documentos muda a partir de 2027.",
      "No Simples Nacional, recolher CBS e IBS por dentro continua sendo o padrão.",
      "O Prime Ges organiza vendas e caixa, mas não emite nota fiscal nem substitui o contador.",
    ],
    body: parseMarkdown(REFORMA_MD),
    related: ["dores-do-mei-e-como-resolver", "erp-para-mei", "erp-para-pequenas-empresas"],
  },
  {
    slug: "dores-do-mei-e-como-resolver",
    category: "gestao",
    title: "As 5 maiores dores do MEI em 2026 (e como resolver sem complicar)",
    metaTitle: "As 5 maiores dores do MEI em 2026 e como resolver",
    summary: "Dinheiro misturado, estoque, lucro, agenda e reforma tributária: como resolver cada dor com organização simples.",
    description:
      "Dores do MEI em 2026: dinheiro misturado, estoque sem controle, lucro invisível, agenda bagunçada e medo da reforma. Veja como resolver sem complicar nada.",
    publishedAt: "2026-12-16",
    coverAlt: "As cinco dores do MEI: dinheiro misturado, estoque, lucro, agenda e reforma tributária",
    images: [
      { src: "/blog/dores-1.png", alt: "As cinco dores do MEI: dinheiro misturado, estoque, lucro, agenda e reforma tributária" },
      { src: "/blog/dores-2.png", alt: "Cada dor do MEI ao lado da primeira atitude para resolver", caption: "Uma primeira atitude para cada dor." },
      { src: "/blog/dores-3.png", alt: "Plano de quatro semanas para organizar o negócio do MEI", caption: "Um passo por semana costuma pegar melhor que tudo de uma vez." },
    ],
    highlights: [
      "Separar o dinheiro e registrar as vendas é o começo de quase toda solução.",
      "Faturamento não é lucro: tire mercadoria, despesas e retirada antes de comemorar.",
      "Estoque mínimo e agenda única evitam perda de venda e de horário.",
      "Organize um problema por vez, em semanas, sem tentar arrumar tudo de uma vez.",
    ],
    body: parseMarkdown(DORES_MEI_MD),
    related: ["reforma-tributaria-mei-e-pequenas-empresas", "erp-para-mei", "separar-dinheiro-da-empresa-e-da-casa"],
  },
  {
    slug: "erp-para-pequenas-empresas-vale-a-pena",
    category: "gestao",
    title: "ERP para pequenas empresas vale a pena? 7 sinais de que você precisa de um",
    metaTitle: "ERP para pequenas empresas vale a pena? 7 sinais",
    summary: "Estoque na cabeça, caixa que não fecha e fiado na memória: veja quando um sistema de gestão compensa.",
    description:
      "ERP para pequenas empresas vale a pena? Veja 7 sinais de que o caderno e a planilha já não dão conta, como fazer a conta e testar um sistema antes de pagar.",
    publishedAt: "2026-12-16",
    coverAlt: "Comparação entre o controle em caderno e planilha e um sistema de gestão",
    images: [
      { src: "/blog/vale-1.png", alt: "Comparação entre o controle em caderno e planilha e um sistema de gestão" },
      { src: "/blog/vale-2.png", alt: "Lista dos sete sinais de que a pequena empresa precisa de um sistema de gestão", caption: "Se vários se repetem na sua rotina, o controle manual já pesa." },
      { src: "/blog/vale-3.png", alt: "Trinta minutos por dia em 26 dias de trabalho somam 13 horas no mês", caption: "Exemplo: troque pelos tempos da sua rotina." },
    ],
    highlights: [
      "Um ERP vale a pena quando o controle manual custa mais tempo e dinheiro que o sistema.",
      "Estoque, caixa, fiado e agenda são onde os sinais aparecem primeiro.",
      "Se ninguém registra o movimento, sistema nenhum ajuda.",
      "Dá para testar o Prime Ges por 15 dias, sem renovação automática depois.",
    ],
    body: parseMarkdown(ERP_VALE_A_PENA_MD),
    related: ["erp-para-pequenas-empresas", "quanto-custa-um-erp-para-pequenas-empresas", "erp-para-mei"],
  },
  {
    slug: "quanto-custa-um-erp-para-pequenas-empresas",
    category: "gestao",
    title: "Quanto custa um ERP para pequenas empresas em 2026?",
    metaTitle: "Quanto custa um ERP para pequenas empresas em 2026?",
    summary: "O que entra no preço de um sistema de gestão, os valores do Prime Ges e como comparar sem surpresa.",
    description:
      "Quanto custa um ERP para pequenas empresas em 2026: o que compõe o preço, os valores dos planos do Prime Ges e como comparar propostas sem ter surpresas.",
    publishedAt: "2026-12-16",
    coverAlt: "Planos do Prime Ges em dezembro de 2026: teste grátis, mensal, trimestral e anual",
    images: [
      { src: "/blog/custo-1.png", alt: "Planos do Prime Ges em dezembro de 2026: teste grátis, mensal, trimestral e anual" },
      { src: "/blog/custo-2.png", alt: "Itens que compõem o preço de um sistema de gestão: mensalidade, implantação, usuários, módulos, suporte e contrato", caption: "Compare o total do primeiro ano, não só a mensalidade." },
      { src: "/blog/custo-3.png", alt: "Perguntas para fazer antes de assinar um sistema de gestão", caption: "Leve esta lista para qualquer proposta." },
    ],
    highlights: [
      "Não existe preço único: compare o total do primeiro ano.",
      "Pergunte sobre implantação, usuários, módulos, multa e cobrança automática.",
      "O Prime Ges tem teste grátis de 15 dias e planos por período.",
      "Não há renovação automática: nada é cobrado sozinho.",
    ],
    body: parseMarkdown(ERP_PRECO_MD),
    related: ["erp-para-pequenas-empresas", "erp-para-pequenas-empresas-vale-a-pena", "erp-para-mei"],
  },
  {
    slug: "erp-para-mei",
    category: "gestao",
    title: "ERP para MEI: o que realmente precisa ter (e o que não precisa)",
    metaTitle: "ERP para MEI: o que precisa ter e o que não precisa",
    summary: "Vendas, caixa e contas em dia sem pagar pelo que não vai usar: o que o MEI precisa em um sistema.",
    description:
      "ERP para MEI: o que o sistema de gestão realmente precisa ter, o que pode esperar, como escolher os módulos pela atividade e começar sem complicar a rotina.",
    publishedAt: "2026-12-16",
    coverAlt: "O que o MEI precisa em um sistema de gestão e o que pode esperar",
    images: [
      { src: "/blog/mei-1.png", alt: "O que o MEI precisa em um sistema de gestão e o que pode esperar" },
      { src: "/blog/mei-2.png", alt: "Rotina do MEI em quatro passos: registrar a venda, conferir o caixa, lançar despesas e ver o resultado", caption: "Um hábito curto, todos os dias." },
      { src: "/blog/mei-3.png", alt: "Módulos para começar conforme a atividade do MEI: produtos, serviços ou os dois", caption: "Comece pelo que a sua atividade usa todo dia." },
    ],
    highlights: [
      "MEI precisa de registro rápido, caixa, contas em dia e uso pelo celular.",
      "Equipe, compras e relatórios em excesso podem esperar.",
      "Dá para desligar os módulos que não usa, sem apagar nada.",
      "O Prime Ges não emite nota fiscal nem substitui o contador.",
    ],
    body: parseMarkdown(ERP_MEI_MD),
    related: ["erp-para-pequenas-empresas", "erp-para-pequenas-empresas-vale-a-pena", "quanto-custa-um-erp-para-pequenas-empresas"],
  },
  {
    slug: "sistema-para-salao-de-beleza-e-barbearia",
    category: "agenda",
    title: "Sistema para salão de beleza e barbearia: agenda online, comissão e caixa",
    metaTitle: "Sistema para salão de beleza e barbearia: como escolher",
    summary: "O que um sistema para salão de beleza e barbearia precisa ter: agenda online, comissão, pacotes, clientes e caixa.",
    description:
      "Sistema para salão de beleza e barbearia: agenda online, agendamento pelo link, comissão por profissional, pacotes, caixa e como escolher o seu.",
    publishedAt: "2026-12-16",
    coverAlt: "Agenda de três profissionais de um salão com os horários do dia preenchidos",
    images: [
      { src: "/blog/salao-1.png", alt: "Agenda de três profissionais de um salão com os horários do dia preenchidos" },
      { src: "/blog/salao-2.png", alt: "Agendamento online em quatro passos: serviço, horário livre, pedido e aprovação", caption: "O horário só fica reservado depois da sua aprovação." },
      { src: "/blog/salao-3.png", alt: "Comissão de três profissionais, calculada sobre os serviços recebidos no mês", caption: "Exemplo: percentuais diferentes sobre o que cada profissional fez e o salão recebeu." },
    ],
    highlights: [
      "Um sistema para salão de beleza e barbearia junta agenda, clientes, comissão e caixa.",
      "No agendamento online, o cliente pede um horário livre e você aprova.",
      "Lembretes pelo WhatsApp saem com o texto pronto; quem envia é você.",
      "O Prime Ges não emite nota fiscal e não cobra sinal pela internet.",
    ],
    body: parseMarkdown(SALAO_MD),
    related: ["mensagem-de-lembrete-e-confirmacao-de-horario", "como-organizar-a-agenda-do-seu-negocio", "como-calcular-o-preco-de-venda"],
  },
  {
    slug: "como-calcular-o-preco-de-venda",
    category: "gestao",
    title: "Como calcular o preço de venda: markup, margem de lucro e exemplos",
    metaTitle: "Como calcular o preço de venda: markup e margem",
    summary: "Calcule o preço de venda sem chutar: custo, impostos, despesas, markup e margem de lucro, com exemplo em números.",
    description:
      "Como calcular o preço de venda de produtos e serviços: custo, despesas, markup e margem de lucro, com exemplo em números e erros de precificação.",
    publishedAt: "2026-12-16",
    coverAlt: "Preço de venda de 80 reais dividido em custo, despesas, impostos, taxa do cartão e lucro",
    images: [
      { src: "/blog/preco-1.png", alt: "Preço de venda de 80 reais dividido em custo, despesas, impostos, taxa do cartão e lucro" },
      { src: "/blog/preco-2.png", alt: "Comparação: somar 50% ao custo deixa 2 reais de lucro, a conta certa deixa 16", caption: "Exemplo: a mesma mercadoria de 40 reais, com duas formas de calcular." },
      { src: "/blog/preco-3.png", alt: "Um desconto de 10% reduz o lucro de 16 para 8,72 reais", caption: "Um desconto de 10% no preço corta o lucro em cerca de 45%." },
    ],
    highlights: [
      "O preço de venda precisa cobrir custo, impostos, taxas e despesas, e ainda deixar lucro.",
      "A conta: custo dividido por 1 menos a soma das porcentagens sobre a venda.",
      "Margem de lucro é calculada sobre a venda; markup é o multiplicador aplicado ao custo.",
      "No exemplo, um desconto de 10% corta o lucro quase pela metade.",
    ],
    body: parseMarkdown(PRECO_DE_VENDA_MD),
    related: ["como-fazer-fluxo-de-caixa-em-7-passos", "erp-para-pequenas-empresas", "como-montar-orcamento-que-o-cliente-aprova"],
  },
  {
    slug: "erp-para-pequenas-empresas",
    category: "gestao",
    title: "ERP para pequenas empresas: o que é, como funciona e como escolher",
    metaTitle: "ERP para pequenas empresas: o que é e como escolher",
    summary: "O que é um ERP, o que um sistema de gestão faz no dia a dia e como escolher sem pagar pelo que não vai usar.",
    description:
      "ERP para pequenas empresas: o que é, módulos do sistema de gestão (vendas, estoque, caixa e financeiro), como escolher, implantar e quanto custa usar um.",
    publishedAt: "2026-12-15",
    updatedAt: "2026-12-16",
    coverAlt: "Sistema de gestão no centro ligado a vendas, clientes, estoque, compras, caixa e financeiro",
    images: [
      { src: "/blog/erp-1.png", alt: "Sistema de gestão no centro ligado a vendas, clientes, estoque, compras, caixa e financeiro" },
      { src: "/blog/erp-2.png", alt: "Uma venda de 4 unidades atualizando estoque, caixa e financeiro", caption: "Exemplo: a venda é registrada uma vez e atualiza estoque, caixa e financeiro." },
      { src: "/blog/erp-3.png", alt: "Implantação do sistema de gestão em quatro semanas", caption: "Um roteiro de quatro semanas para começar sem parar o negócio." },
    ],
    highlights: [
      "ERP é um sistema de gestão que liga vendas, estoque, compras, caixa e financeiro.",
      "Para pequenas empresas, vale o ERP que resolve as tarefas do dia e que a equipe consegue usar.",
      "Antes de contratar, veja como vai emitir se o sistema não emite nota fiscal.",
      "O Prime Ges é um sistema de gestão online e não emite nota fiscal.",
    ],
    body: parseMarkdown(ERP_MD),
    related: ["erp-para-pequenas-empresas-vale-a-pena", "quanto-custa-um-erp-para-pequenas-empresas", "erp-para-mei"],
  },
  {
    slug: "como-fazer-fluxo-de-caixa-em-7-passos",
    category: "caixa",
    title: "Fluxo de caixa em 7 passos: como controlar o dinheiro do negócio, com exemplo",
    metaTitle: "Fluxo de caixa em 7 passos, com exemplo",
    summary: "Saiba o que entra, o que sai e em que semana o dinheiro pode faltar, com um mês de exemplo em números.",
    description:
      "Como fazer o fluxo de caixa de um pequeno negócio em 7 passos, com um mês de exemplo em números, rotina semanal e o que fazer se faltar dinheiro.",
    publishedAt: "2026-12-15",
    coverAlt: "Gráfico de entradas e saídas em quatro semanas, com saldo de 800 reais no fim do mês",
    images: [
      { src: "/blog/fluxo-1.png", alt: "Gráfico de entradas e saídas em quatro semanas, com saldo de 800 reais no fim do mês" },
      { src: "/blog/fluxo-2.png", alt: "Gráfico do saldo em quatro semanas, ficando negativo na terceira", caption: "Exemplo: o mês fecha positivo, mas na terceira semana faltariam 400 reais." },
      { src: "/blog/fluxo-3.png", alt: "Rotina do fluxo de caixa: todo dia registrar, toda semana projetar e todo mês comparar", caption: "Registrar todo dia, projetar toda semana e comparar todo mês." },
    ],
    highlights: [
      "Comece pelo saldo real de hoje e anote cada entrada na data em que o dinheiro chega.",
      "Olhe quatro semanas à frente: saldo inicial, mais entradas, menos saídas.",
      "Um mês pode terminar positivo e ainda assim faltar dinheiro no meio dele.",
      "O Prime Ges mostra o caixa e as contas em aberto; a projeção das próximas semanas você monta em uma tabela.",
    ],
    body: parseMarkdown(FLUXO_CAIXA_MD),
    related: ["fechamento-de-caixa-passo-a-passo", "separar-dinheiro-da-empresa-e-da-casa"],
  },
  {
    slug: "mensagem-de-lembrete-e-confirmacao-de-horario",
    category: "agenda",
    title: "Mensagem de lembrete e confirmação: modelos prontos para reduzir faltas na agenda",
    metaTitle: "Mensagem de lembrete de horário: modelos prontos",
    summary: "Modelos prontos de confirmação e lembrete para salão, estética e lava-rápido, e como mandar sem perder tempo.",
    description:
      "Modelos prontos de mensagem de confirmação e lembrete de horário por ramo, quando enviar cada uma e como fazer isso pela Agenda do Prime Ges.",
    publishedAt: "2026-12-15",
    coverAlt: "Celular com mensagem de confirmação de horário e calendário marcando a quinta-feira às 14h30",
    images: [
      { src: "/blog/lembrete-1.png", alt: "Celular com mensagem de confirmação de horário e calendário marcando a quinta-feira às 14h30" },
      { src: "/blog/lembrete-2.png", alt: "Agenda da semana com quatro horários vazios por falta de aviso", caption: "Exemplo: quatro faltas sem aviso em uma semana deixam quatro horários vazios." },
      { src: "/blog/lembrete-3.png", alt: "Linha do tempo: confirmação ao marcar, lembrete na véspera e remarcação se o cliente faltar", caption: "Uma rotina simples: confirmar ao marcar, lembrar na véspera e remarcar quem faltar." },
    ],
    highlights: [
      "Mensagem curta, com dia da semana, data, hora e serviço, deixa pouca margem para dúvida.",
      "Mande a confirmação logo ao marcar e o lembrete na véspera (ou na manhã do dia, para horários à tarde).",
      "Tenha uma resposta pronta para quem avisa que não vem e outra para quem falta sem avisar.",
      "No Prime Ges, os botões da Agenda abrem o WhatsApp com a mensagem pronta e você decide enviar: nada sai sozinho.",
    ],
    body: parseMarkdown(LEMBRETE_MD),
    related: ["como-organizar-a-agenda-do-seu-negocio", "como-montar-orcamento-que-o-cliente-aprova"],
  },
  {
    slug: "como-fazer-inventario-de-estoque",
    category: "estoque",
    title: "Como fazer o inventário de estoque do seu negócio em uma tarde",
    metaTitle: "Como fazer inventário de estoque: passo a passo",
    summary: "Um passo a passo simples para contar a mercadoria, achar diferenças e manter o saldo em dia.",
    description:
      "Passo a passo para fazer o inventário de estoque de uma pequena empresa: quando contar, como achar diferenças e como manter o saldo certo depois.",
    publishedAt: "2026-12-15",
    coverAlt: "Prateleiras de um estoque organizadas por categoria: bebidas, mercearia e limpeza",
    images: [
      { src: "/blog/inventario-1.png", alt: "Prateleiras de um estoque organizadas por categoria: bebidas, mercearia e limpeza" },
      { src: "/blog/inventario-2.png", alt: "Tabela que compara o saldo registrado com o contado e destaca as diferenças", caption: "Exemplo: só os itens com diferença precisam de recontagem." },
      { src: "/blog/inventario-3.png", alt: "Venda baixa o estoque, compra dá entrada, ajuste fica anotado e a contagem confirma o saldo", caption: "O saldo se mantém quando o dia a dia é registrado." },
    ],
    body: [
      { h2: "Escolha o momento certo" },
      { p: "O horário ideal para contar é quando o negócio está parado: antes de abrir, depois de fechar ou em um dia de pouco movimento. Avise a equipe e evite receber mercadoria no mesmo período." },
      { h2: "Passo a passo" },
      {
        ul: [
          "Separe uma folha ou uma lista por prateleira ou por categoria.",
          "Conte item por item, sem olhar o saldo do sistema, para não se deixar influenciar.",
          "Anote à parte o que está vencido, danificado ou sem etiqueta.",
          "Compare o que você contou com o saldo registrado e circule as diferenças.",
          "Conte de novo só os itens com diferença antes de ajustar qualquer valor.",
        ],
      },
      { img: 2 },
      { h2: "O que fazer com as diferenças" },
      { p: "Diferença pequena costuma ser erro de lançamento ou de contagem. Diferença grande pede investigação: venda sem registro, entrada de mercadoria não lançada ou perda. Ajuste o saldo e anote o motivo para não repetir." },
      { h2: "Como manter o saldo em dia depois" },
      { p: "O inventário só funciona se o dia a dia também for registrado. Quando cada venda baixa o estoque e cada compra recebida dá entrada, a contagem passa a confirmar o saldo em vez de refazê-lo." },
      { img: 3 },
      { p: "No Prime Ges, a venda concluída [baixa o estoque](/recursos#mercadoria), o recebimento de uma compra dá entrada e o saldo baixo aparece em destaque. O ajuste manual de quantidade fica registrado no histórico de movimentações." },
    ],
    related: ["fechamento-de-caixa-passo-a-passo", "separar-dinheiro-da-empresa-e-da-casa"],
  },
  {
    slug: "fechamento-de-caixa-passo-a-passo",
    category: "caixa",
    title: "Fechamento de caixa: passo a passo para conferir o dia sem sustos",
    metaTitle: "Fechamento de caixa: passo a passo para pequenos negócios",
    summary: "Como abrir, movimentar e fechar o caixa, e o que fazer quando o valor contado não bate.",
    description:
      "Aprenda a abrir, movimentar e fechar o caixa do dia em um pequeno negócio e o que conferir quando o dinheiro contado não bate com o esperado.",
    publishedAt: "2026-12-15",
    coverAlt: "Gaveta de caixa com notas e moedas e o saldo esperado do dia",
    images: [
      { src: "/blog/caixa-1.png", alt: "Gaveta de caixa com notas e moedas e o saldo esperado do dia" },
      { src: "/blog/caixa-2.png", alt: "Conta do saldo esperado: abertura de 100, mais 850 em dinheiro, menos 120 de saídas, igual a 830", caption: "Exemplo: o que deve estar na gaveta no fim do dia." },
      { src: "/blog/caixa-3.png", alt: "Lista do que conferir quando o caixa não bate: contagem, vendas, retiradas e anotação", caption: "Quando o valor não bate, confira nesta ordem." },
    ],
    body: [
      { h2: "Comece pela abertura" },
      { p: "O caixa do dia começa com o valor inicial, o troco. Registre quanto há na gaveta antes da primeira venda: sem esse ponto de partida, o fechamento não tem como bater." },
      { h2: "Registre tudo que entra e sai" },
      {
        ul: [
          "Vendas por forma de pagamento: dinheiro, Pix e cartão.",
          "Retiradas (sangrias) e reforços de troco, sempre com um motivo.",
          "Pagamentos feitos com dinheiro do caixa, como uma compra pequena.",
        ],
      },
      { h2: "Feche e confira" },
      { p: "No fim do expediente, conte o dinheiro físico e compare com o saldo esperado: valor de abertura mais as entradas em dinheiro, menos as saídas. Os recebimentos em Pix e cartão você confere pelo extrato do banco e da maquininha." },
      { img: 2 },
      { h2: "Se o valor não bater" },
      {
        ul: [
          "Refaça a contagem das notas e moedas.",
          "Procure uma venda sem registro ou lançada duas vezes.",
          "Veja se alguma retirada ficou sem anotação.",
          "Anote a diferença e o motivo, mesmo que pequena.",
        ],
      },
      { img: 3 },
      { p: "Diferenças que se repetem apontam um hábito a corrigir, não falta de sorte." },
      { h2: "No Prime Ges" },
      { p: "O [caixa](/recursos#dinheiro) abre e fecha com o saldo esperado, recebe as vendas e aceita movimentações avulsas. O [financeiro](/recursos#dinheiro) mostra contas a pagar e a receber e o resultado do mês." },
    ],
    related: ["separar-dinheiro-da-empresa-e-da-casa", "como-fazer-inventario-de-estoque"],
  },
  {
    slug: "como-montar-orcamento-que-o-cliente-aprova",
    category: "orcamentos",
    title: "Como montar um orçamento que o cliente aprova",
    metaTitle: "Como montar um orçamento para o cliente aprovar",
    summary: "O que colocar na proposta para o cliente entender o que está comprando e decidir mais rápido.",
    description:
      "Veja o que não pode faltar em um orçamento de serviços, como escrever de forma clara e como acompanhar a resposta do cliente depois do envio.",
    publishedAt: "2026-12-15",
    coverAlt: "Orçamento de serviços com itens, desconto, total e validade de 7 dias",
    images: [
      { src: "/blog/orcamento-1.png", alt: "Orçamento de serviços com itens, desconto, total e validade de 7 dias" },
      { src: "/blog/orcamento-2.png", alt: "Comparação entre uma descrição de serviço que gera dúvida e outra clara", caption: "Diga o que está e o que não está incluído." },
      { src: "/blog/orcamento-3.png", alt: "Depois de enviar o orçamento: combinar o retorno, voltar a falar e marcar a resposta", caption: "O acompanhamento depois do envio." },
    ],
    body: [
      { h2: "O que não pode faltar" },
      {
        ul: [
          "Nome do cliente e data.",
          "Cada serviço ou produto com quantidade e valor.",
          "Desconto, quando houver, mostrado em separado.",
          "Validade da proposta.",
          "Condições de pagamento e prazo de execução.",
        ],
      },
      { h2: "Escreva para quem vai ler" },
      { p: "Evite siglas e termos técnicos. Descreva o serviço pelo que o cliente recebe, como \"polimento e proteção da pintura\", e deixe claro o que está e o que não está incluído. Dúvida na proposta vira demora na resposta." },
      { img: 2 },
      { h2: "Validade e acompanhamento" },
      { p: "Preço muda e agenda enche. Uma validade curta, como 7 dias, cria o momento de decidir. Depois de enviar, combine quando você vai perguntar se o cliente tem dúvidas: muitos orçamentos ficam parados só porque ninguém voltou a falar." },
      { img: 3 },
      { h2: "No Prime Ges" },
      { p: "Monte o [orçamento](/recursos#atendimento) com itens, desconto, validade e condições, baixe o PDF para enviar ao cliente e marque como enviado, aprovado ou recusado. Assim você vê quais propostas ainda aguardam resposta." },
    ],
    related: ["como-organizar-a-agenda-do-seu-negocio", "separar-dinheiro-da-empresa-e-da-casa"],
  },
  {
    slug: "como-organizar-a-agenda-do-seu-negocio",
    category: "agenda",
    title: "Como organizar a agenda e reduzir horários vazios",
    metaTitle: "Como organizar a agenda de um negócio de serviços",
    summary: "Boas práticas para marcar, confirmar e acompanhar atendimentos sem confusão.",
    description:
      "Boas práticas para organizar a agenda de um negócio de serviços: duração real de cada atendimento, confirmação, encaixes e acompanhamento de clientes.",
    publishedAt: "2026-12-15",
    coverAlt: "Agenda de uma semana com atendimentos marcados e alguns horários livres",
    images: [
      { src: "/blog/agenda-1.png", alt: "Agenda de uma semana com atendimentos marcados e alguns horários livres" },
      { src: "/blog/agenda-2.png", alt: "Gráfico do atraso que se acumula quando se reserva 30 minutos para um serviço de 40", caption: "Exemplo: dez minutos a mais por cliente viram 50 no sexto." },
      { src: "/blog/agenda-3.png", alt: "Confirmação no dia anterior permite preencher o horário de quem não vai", caption: "Confirmar antes dá tempo de chamar outra pessoa." },
    ],
    body: [
      { h2: "Defina o tempo real de cada serviço" },
      { p: "Uma agenda confiável começa com a duração verdadeira de cada serviço. Se uma lavagem leva 40 minutos e você reserva 30, o dia inteiro atrasa." },
      { img: 2 },
      { h2: "Confirme com antecedência" },
      { p: "Mande uma mensagem de confirmação no dia anterior. É simples e dá ao cliente a chance de avisar que não vem, para você encaixar outra pessoa." },
      { img: 3 },
      { h2: "Cuide dos encaixes e dos buracos" },
      {
        ul: [
          "Mantenha uma lista de clientes que aceitam horário de última hora.",
          "Agrupe atendimentos parecidos para o profissional não ficar trocando de tarefa.",
          "Reserve uma folga entre atendimentos longos.",
        ],
      },
      { h2: "Acompanhe quem volta" },
      { p: "Olhe o histórico de cada cliente: quem some há meses merece uma mensagem de retorno." },
      { h2: "No Prime Ges" },
      { p: "A [agenda](/recursos#atendimento) organiza os horários por profissional, com visão do dia e da semana, e o atendimento concluído gera a venda. Também dá para [receber pedidos de horário por um link](/recursos#online): você aprova cada um antes de o horário ser reservado." },
    ],
    related: ["como-montar-orcamento-que-o-cliente-aprova", "fechamento-de-caixa-passo-a-passo"],
  },
  {
    slug: "separar-dinheiro-da-empresa-e-da-casa",
    category: "gestao",
    title: "Como separar o dinheiro da empresa do dinheiro de casa",
    metaTitle: "Como separar o dinheiro da empresa do dinheiro pessoal",
    summary: "O hábito mais simples para enxergar o resultado do negócio, principalmente para quem é MEI.",
    description:
      "Passos práticos para separar as finanças da empresa das finanças pessoais, definir uma retirada e enxergar o resultado do mês no pequeno negócio e no MEI.",
    publishedAt: "2026-12-15",
    coverAlt: "Gastos do negócio de um lado e gastos de casa do outro",
    images: [
      { src: "/blog/separar-1.png", alt: "Gastos do negócio de um lado e gastos de casa do outro" },
      { src: "/blog/separar-2.png", alt: "Caminho do dinheiro: vendas na conta do negócio, retirada fixa e contas de casa", caption: "A retirada é a única passagem do negócio para casa." },
      { src: "/blog/separar-3.png", alt: "Retirada fixa de 2.000 por mês e a reserva formada em três meses de resultado diferente", caption: "Exemplo: os meses fortes cobrem o mês fraco." },
    ],
    body: [
      { h2: "Por que isso importa" },
      { p: "Quando tudo sai da mesma conta, fica impossível saber se o negócio dá lucro ou se está sendo sustentado por outra renda. Separar é o primeiro passo para decidir com números." },
      { h2: "Passos práticos" },
      {
        ul: [
          "Use uma conta, ou ao menos um controle à parte, só para o negócio.",
          "Defina uma retirada fixa para você, no mesmo dia todo mês.",
          "Pague as contas do negócio só com o dinheiro do negócio.",
          "Registre toda retirada como saída, e não como sobra do caixa.",
          "Confira o resultado do mês antes de aumentar a retirada.",
        ],
      },
      { img: 2 },
      { h2: "Quanto retirar" },
      { p: "Não existe número mágico: comece por um valor que o resultado do mês realmente cobre. Se o resultado varia, retire menos nos meses fortes e guarde uma reserva para os fracos." },
      { img: 3 },
      { h2: "O que este texto não substitui" },
      { p: "Guia mensal e declaração anual do MEI seguem nos canais oficiais ou com o contador. O Prime Ges não emite nota fiscal e não substitui a contabilidade." },
      { h2: "No Prime Ges" },
      { p: "O [caixa](/recursos#dinheiro) e o [financeiro](/recursos#dinheiro) registram entradas, saídas, contas a pagar e a receber e mostram o resultado do mês, para você enxergar o que sobrou de verdade. Veja também [para quem o sistema foi feito](/para-quem-e)." },
    ],
    related: ["fechamento-de-caixa-passo-a-passo", "como-fazer-inventario-de-estoque"],
  },
];
