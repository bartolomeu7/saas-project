import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { cap, customerWords, moduleName, nicheTexts, nouns, ownModuleLabel, productGender } from "../../src/config/niche-labels.ts";
import { NICHES } from "../../src/config/niches.ts";
import { saleStatusLabel } from "../../src/types/sale.ts";
import { NAV_GROUPS } from "../../src/components/app/nav-items.ts";

const items = NAV_GROUPS.flatMap((g) => g.items);

describe("nomes dos módulos por ramo", () => {
  it("ramo genérico, vazio ou desconhecido mantém os nomes de sempre, sem dica", () => {
    for (const niche of ["generico", "sumiu", "", null, undefined]) {
      for (const item of items) assert.deepEqual(moduleName(niche, item.href, item.label), { label: item.label }, `${niche} ${item.href}`);
    }
  });

  it("construção civil usa a linguagem da obra", () => {
    const name = (href, fallback) => moduleName("construcao_civil", href, fallback).label;
    assert.equal(name("/app/orcamentos", "Orçamentos"), "Orçamento de obra");
    assert.equal(name("/app/rh", "RH"), "Funcionários e diárias");
    assert.equal(name("/app/produtos", "Produtos"), "Materiais");
    assert.equal(name("/app/financeiro", "Financeiro"), "Dinheiro");
  });

  it("todo módulo do menu tem nome e dica em todo ramo que não é o genérico", () => {
    for (const niche of NICHES.filter((n) => n.slug !== "generico")) {
      for (const item of items) {
        const named = moduleName(niche.slug, item.href, item.label);
        assert.ok(named.label.length > 0 && named.hint, `${niche.slug} ${item.href}`);
      }
    }
  });

  it("só troca o texto: endereço e permissão do item ficam como estão", () => {
    for (const item of items) assert.deepEqual(Object.keys(moduleName("construcao_civil", item.href, item.label)).sort(), ["hint", "label"]);
    assert.match(readFileSync(new URL("../../src/components/app/visible-nav.ts", import.meta.url), "utf8"), /\.\.\.item, \.\.\.named/);
  });

  it("menu, busca, breadcrumb e cartões do painel usam o ramo da empresa", () => {
    const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
    assert.match(read("src/components/app/app-shell.tsx"), /niche=\{company\.niche\}/);
    assert.match(read("src/components/app/app-sidebar.tsx"), /visibleNavGroups\(role, disabledModules, niche\)/);
    assert.match(read("src/components/app/command-menu.tsx"), /visibleNavGroups\(role, disabledModules, niche\)/);
    assert.match(read("src/components/app/header.tsx"), /navModules\(company\.niche\)/);
    assert.match(read("src/components/app/niche-modules.tsx"), /visibleNavGroups\(role, disabled, profile\.slug\)/);
  });
});

describe("fase 1: lava-rápido e estética automotiva", () => {
  const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
  const frozen = JSON.parse(read("tests/unit/fixtures/niche-labels-other-niches.json"));

  it("os outros ramos continuam com os mesmos nomes, dicas e textos de antes (foto congelada)", () => {
    for (const [slug, expected] of Object.entries(frozen)) {
      for (const item of items) assert.deepEqual(moduleName(slug, item.href, item.label), expected.names[item.href], `${slug} ${item.href}`);
      // as palavras de atendimento (fase "palavras do salão") são as únicas chaves novas dos ramos de carro e do salão
      const now = Object.fromEntries(Object.entries(nicheTexts(slug)).filter(([key]) => !["quoteNoun", "salesName", "saleNoun", "saleMasculine", "chatExamples", "exampleService", "preferencesHint", "purchaseItem"].includes(key)));
      assert.deepEqual(now, expected.texts, `${slug} textos das telas`);
    }
    // os ramos da vez (fase 5: mercadinho e loja; construção civil ganhou palavras de tela) saem da foto; todos os outros ficam nela
    assert.ok(!("mercadinho" in frozen) && !("loja_roupas" in frozen) && !("construcao_civil" in frozen) && ["lava_rapido", "estetica_automotiva", "padaria", "lanchonete", "acai", "estetica"].every((slug) => slug in frozen));
  });

  it("cada ramo de carro tem a sua lista, com a especialidade dele", () => {
    const name = (niche, href, fallback) => moduleName(niche, href, fallback).label;
    assert.equal(name("lava_rapido", "/app/agenda", "Agenda"), "Agenda de lavagens");
    assert.equal(name("estetica_automotiva", "/app/agenda", "Agenda"), "Agenda de serviços");
    assert.equal(name("estetica_automotiva", "/app/orcamentos", "Orçamentos"), "Orçamentos de serviço");
    assert.equal(name("lava_rapido", "/app/orcamentos", "Orçamentos"), "Orçamentos");
    assert.equal(name("lava_rapido", "/app/estoque", "Estoque"), "Produtos de limpeza");
    assert.equal(name("estetica_automotiva", "/app/estoque", "Estoque"), "Produtos e materiais");
  });

  it("as palavras das telas seguem o ramo; sem texto do ramo, vale o tipo de empresa de sempre", () => {
    assert.equal(nicheTexts("lava_rapido").newSaleLabel, "Novo atendimento");
    assert.deepEqual(nicheTexts("estetica_automotiva").suggestedServiceCategories, ["Polimento", "Vitrificação", "Higienização", "Proteção de pintura"]);
    for (const slug of ["generico", null, undefined, "sumiu"]) assert.deepEqual(nicheTexts(slug), {});
    const sale = read("src/config/sale-segments.ts");
    assert.match(sale, /nicheTexts\(niche\)\.newSaleLabel \?\? fallback/);
    assert.match(read("src/config/service-segments.ts"), /nicheTexts\(niche\)\.suggestedServiceCategories \?\? base\.suggestedCategories/);
  });

  it("a busca também acha pelo nome de sempre", () => {
    assert.match(read("src/components/app/command-menu.tsx"), /ir para \$\{item\.label\} \$\{item\.alias \?\? ""\}/);
    assert.match(read("src/components/app/visible-nav.ts"), /alias: named\.label === item\.label \? undefined : item\.label/);
  });

  it("tela de vendas, início e atalhos passam o ramo", () => {
    assert.match(read("src/app/(app)/app/vendas/page.tsx"), /getSaleSegmentHints\(current\.company\.business_type, current\.company\.niche\)/);
    assert.match(read("src/app/(app)/app/page.tsx"), /getSaleSegmentHints\(company\.business_type, company\.niche\)/);
    assert.match(read("src/app/(app)/app/page.tsx"), /<QuickActions businessType=\{company\.business_type\} niche=\{company\.niche\}/);
  });
});

describe("fase 2: padaria", () => {
  const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
  const name = (href, fallback) => moduleName("padaria", href, fallback).label;

  it("a padaria tem lista própria, sem dividir com lanchonete e açaí", () => {
    assert.equal(name("/app/produtos", "Produtos"), "Produtos do balcão");
    assert.equal(name("/app/estoque", "Estoque"), "Insumos e estoque");
    assert.equal(name("/app/orcamentos", "Orçamentos"), "Encomendas");
    assert.equal(name("/app/caixa", "Caixa"), "Caixa e fechamento do dia");
    assert.equal(name("/app/compras", "Compras"), "Compra de insumos");
    assert.equal(name("/app/vendas", "Vendas"), "Vendas do balcão");
    assert.equal(name("/app/pedidos", "Pedidos online"), "Pedidos online");
  });

  it("as palavras das telas viram encomenda e as categorias seguem o ramo", () => {
    const texts = nicheTexts("padaria");
    assert.equal(texts.newQuoteLabel, "Nova encomenda");
    assert.deepEqual(texts.suggestedProductCategories, ["Pães", "Bolos", "Salgados", "Bebidas"]);
    assert.match(read("src/config/product-segments.ts"), /nicheTexts\(niche\)\.suggestedProductCategories \?\? base\.suggestedCategories/);
    assert.match(read("src/app/(app)/app/produtos/categorias/nova/page.tsx"), /getProductSegmentHints\(current\.company\.business_type, current\.company\.niche\)/);
    assert.match(read("src/app/(app)/app/orcamentos/page.tsx"), /texts\.newQuoteLabel \?\? "Novo orçamento"/);
    assert.match(read("src/app/(app)/app/orcamentos/novo/page.tsx"), /nicheTexts\(current\.company\.niche\)\.newQuoteLabel/);
    assert.match(read("src/components/app/quick-actions.tsx"), /nicheTexts\(niche\)\.newQuoteLabel \?\? "Novo orçamento"/);
  });
});

describe("fase 3: lanchonete, pizzaria e açaí", () => {
  const name = (niche, href, fallback) => moduleName(niche, href, fallback).label;

  it("cada um tem a sua lista, e a lista comum de comida deixou de existir", () => {
    for (const niche of ["lanchonete", "acai"]) {
      assert.equal(name(niche, "/app/produtos", "Produtos"), "Cardápio", niche);
      assert.equal(name(niche, "/app/vendas", "Vendas"), "Pedidos do balcão", niche);
      assert.equal(name(niche, "/app/estoque", "Estoque"), "Insumos e estoque", niche);
      assert.equal(name(niche, "/app/compras", "Compras"), "Compra de insumos", niche);
      assert.equal(name(niche, "/app/caixa", "Caixa"), "Caixa e fechamento do dia", niche);
      assert.equal(name(niche, "/app/pedidos", "Pedidos online"), "Pedidos online", niche);
    }
    assert.notEqual(moduleName("lanchonete", "/app/produtos", "Produtos").hint, moduleName("acai", "/app/produtos", "Produtos").hint);
    assert.ok(!readFileSync(new URL("../../src/config/niche-labels.ts", import.meta.url), "utf8").includes("FOOD"));
    assert.equal(name("padaria", "/app/vendas", "Vendas"), "Vendas do balcão");
  });

  it("as palavras das telas viram pedido e as categorias seguem o ramo", () => {
    assert.equal(nicheTexts("lanchonete").newSaleLabel, "Novo pedido");
    assert.equal(nicheTexts("acai").salesEmptyTitle, "Você ainda não possui pedidos.");
    assert.deepEqual(nicheTexts("lanchonete").suggestedProductCategories, ["Lanches", "Pizzas", "Porções", "Bebidas", "Sobremesas"]);
    assert.deepEqual(nicheTexts("acai").suggestedProductCategories, ["Açaí", "Sorvetes", "Coberturas", "Bebidas"]);
  });
});

describe("fase 4: salão, barbearia e estética", () => {
  const name = (href, fallback) => moduleName("estetica", href, fallback).label;

  it("nomes do menu do salão, com o resto igual ao de sempre", () => {
    assert.equal(name("/app/equipe", "Equipe"), "Profissionais e acesso");
    assert.equal(name("/app/vendas", "Vendas"), "Atendimentos");
    assert.equal(name("/app/produtos", "Produtos"), "Produtos para vender");
    assert.equal(name("/app/estoque", "Estoque"), "Produtos de uso e estoque");
    assert.equal(name("/app/caixa", "Caixa"), "Caixa do dia");
    assert.equal(name("/app/servicos", "Serviços"), "Serviços e preços");
    assert.equal(name("/app/rh", "RH"), "Funcionários e comissão");
    assert.equal(name("/app/agenda", "Agenda"), "Agenda");
    assert.equal(name("/app/pedidos", "Pedidos online"), "Pedidos online");
    assert.match(moduleName("estetica", "/app/vendas", "Vendas").hint ?? "", /Comanda/);
  });

  it("palavras das telas e categorias seguem o ramo", () => {
    assert.equal(nicheTexts("estetica").newSaleLabel, "Novo atendimento");
    assert.equal(nicheTexts("estetica").salesEmptyTitle, "Você ainda não possui atendimentos.");
    assert.ok(nicheTexts("estetica").suggestedServiceCategories.includes("Barba"));
    assert.ok(nicheTexts("estetica").suggestedProductCategories.includes("Barba"));
  });

  it("o ramo se chama Salão / Barbearia / Estética e o código interno continua estetica", () => {
    const src = readFileSync(new URL("../../src/config/niches.ts", import.meta.url), "utf8");
    assert.match(src, /slug: "estetica",\s+name: "Salão \/ Barbearia \/ Estética"/);
  });
});

describe("fase 6: construção civil", () => {
  const name = (href, fallback) => moduleName("construcao_civil", href, fallback).label;

  it("os nomes do menu continuam os de antes e a agenda e a fidelidade ganham dica", () => {
    assert.equal(name("/app/orcamentos", "Orçamentos"), "Orçamento de obra");
    assert.equal(name("/app/vendas", "Vendas"), "Cobranças");
    assert.equal(name("/app/rh", "RH"), "Funcionários e diárias");
    assert.match(moduleName("construcao_civil", "/app/agenda", "Agenda").hint ?? "", /vistoria/);
    assert.equal(name("/app/agenda", "Agenda"), "Agenda");
    assert.equal(name("/app/pedidos", "Pedidos online"), "Pedidos online");
  });

  it("palavras das telas, orçamento e categorias seguem a obra", () => {
    const t = nicheTexts("construcao_civil");
    assert.equal(t.newSaleLabel, "Nova cobrança");
    assert.equal(t.salesEmptyTitle, "Você ainda não possui cobranças.");
    assert.equal(t.newQuoteLabel, "Novo orçamento de obra");
    assert.equal(t.quotesEmptyTitle, "Nenhum orçamento de obra ainda.");
    assert.ok(t.suggestedServiceCategories.includes("Pedreiro") && t.suggestedServiceCategories.includes("Elétrica"));
    assert.ok(t.suggestedProductCategories.includes("Cimento e areia") && t.suggestedProductCategories.includes("Tintas"));
  });
});

describe("fase 5: mercadinho e loja de roupas", () => {
  const name = (niche, href, fallback) => moduleName(niche, href, fallback).label;

  it("mercadinho tem lista própria", () => {
    assert.equal(name("mercadinho", "/app/produtos", "Produtos"), "Produtos");
    assert.equal(name("mercadinho", "/app/estoque", "Estoque"), "Estoque e reposição");
    assert.equal(name("mercadinho", "/app/compras", "Compras"), "Compra de mercadoria");
    assert.equal(name("mercadinho", "/app/vendas", "Vendas"), "Vendas do balcão");
    assert.equal(name("mercadinho", "/app/caixa", "Caixa"), "Caixa e fechamento do dia");
    assert.equal(name("mercadinho", "/app/pedidos", "Pedidos online"), "Pedidos online");
  });

  it("loja de roupas tem lista própria e a venda continua se chamando Vendas", () => {
    assert.equal(name("loja_roupas", "/app/produtos", "Produtos"), "Peças");
    assert.equal(name("loja_roupas", "/app/estoque", "Estoque"), "Estoque de peças");
    assert.equal(name("loja_roupas", "/app/compras", "Compras"), "Compra de peças");
    assert.equal(name("loja_roupas", "/app/vendas", "Vendas"), "Vendas");
    assert.equal(name("loja_roupas", "/app/caixa", "Caixa"), "Caixa e fechamento do dia");
  });

  it("as dicas não prometem o que o sistema não tem (grade, validade, crediário, etiqueta, nota fiscal)", () => {
    const src = readFileSync(new URL("../../src/config/niche-labels.ts", import.meta.url), "utf8");
    const block = src.slice(src.indexOf("const MERCADINHO"), src.indexOf("const LANCHONETE"));
    assert.ok(block.includes("LOJA_ROUPAS"));
    assert.doesNotMatch(block, /grade|validade|crediário|etiqueta|nota fiscal|carnê|parcel/i);
  });

  it("categorias de produto seguem o ramo", () => {
    assert.ok(nicheTexts("mercadinho").suggestedProductCategories.includes("Hortifruti"));
    assert.ok(nicheTexts("loja_roupas").suggestedProductCategories.includes("Calçados"));
  });
});


describe("construção civil: palavras dentro das telas", () => {
  it("painel, cobrança nova e item do orçamento falam de obra", () => {
    const t = nicheTexts("construcao_civil");
    assert.equal(t.salesName, "Cobranças");
    assert.equal(t.productsName, "Materiais");
    assert.equal(t.productsCount, "material(is)");
    assert.equal(t.quoteProductType, "Material");
    assert.equal(t.newSaleLabel, "Nova cobrança");
  });

  it("os outros ramos não ganham essas palavras (as telas seguem iguais)", () => {
    for (const niche of Object.keys(NICHES).filter((n) => n !== "construcao_civil")) {
      const t = nicheTexts(niche);
      assert.equal(t.salesName, undefined, niche);
      if (niche !== "loja_roupas") assert.equal(t.productsName, undefined, niche);
      if (niche !== "loja_roupas") assert.equal(t.quoteProductType, undefined, niche);
    }
  });

  it("ownModuleLabel só devolve o nome que o próprio ramo deu", () => {
    assert.equal(ownModuleLabel("construcao_civil", "/app/financeiro"), "Dinheiro");
    assert.equal(ownModuleLabel("generico", "/app/financeiro"), undefined);
    assert.equal(ownModuleLabel(null, "/app/financeiro"), undefined);
  });
});

describe("construção civil: palavras de cobrança e material nas telas", () => {
  it("a obra diz cobrança e material", () => {
    assert.deepEqual(nouns("construcao_civil"), { g: "a", sale: "cobrança", sales: "cobranças", product: "material", products: "materiais" });
    assert.equal(cap("cobrança"), "Cobrança");
  });

  it("os outros ramos e o genérico seguem com venda e produto", () => {
    for (const niche of [...Object.keys(NICHES).filter((n) => !["construcao_civil", "estetica", "lava_rapido", "estetica_automotiva"].includes(n)), "generico", null, undefined, "sumiu"]) {
      assert.deepEqual(nouns(niche), { g: "a", sale: "venda", sales: "vendas", product: "produto", products: "produtos" }, String(niche));
    }
  });
});

describe("salão e ramos de carro: atendimento por dentro das telas", () => {
  it("dizem atendimento onde o resto diz venda; produto segue produto", () => {
    for (const niche of ["estetica", "lava_rapido", "estetica_automotiva"]) {
      assert.deepEqual(nouns(niche), { g: "o", sale: "atendimento", sales: "atendimentos", product: "produto", products: "produtos" }, niche);
    }
  });

  it("lanchonete e açaí dizem pedido (masculino) por dentro das telas", () => {
    for (const niche of ["lanchonete", "acai"]) {
      assert.deepEqual(nouns(niche), { g: "o", sale: "pedido", sales: "pedidos", product: "produto", products: "produtos" }, niche);
    }
  });

  it("concluído/cancelado no masculino; rascunho e cortesia não mudam", () => {
    assert.deepEqual(["completed", "cancelled", "draft", "courtesy"].map((s) => saleStatusLabel(s, true)), ["Concluído", "Cancelado", "Rascunho", "Cortesia"]);
    assert.deepEqual(["completed", "cancelled"].map((s) => saleStatusLabel(s)), ["Concluída", "Cancelada"]);
  });

  it("exemplos do Assistente, das mensagens e das preferências são só do salão", () => {
    const salao = nicheTexts("estetica");
    assert.match(salao.chatExamples.join(" "), /corte/);
    assert.ok(!/lavagem|polimento/i.test(salao.chatExamples.join(" ") + salao.exampleService));
    for (const niche of ["lava_rapido", "estetica_automotiva", "padaria", "construcao_civil", "generico"]) {
      const t = nicheTexts(niche);
      assert.ok(!t.chatExamples && !t.exampleService && !t.preferencesHint, niche);
    }
  });

  it("ficha do cliente: atendimento no salão e no carro, cobrança na obra, compras nos demais", () => {
    for (const niche of ["estetica", "lava_rapido", "estetica_automotiva"]) assert.equal(customerWords(niche).tab, "Atendimentos", niche);
    assert.equal(customerWords("construcao_civil").last, "Última cobrança");
    for (const niche of ["padaria", "lanchonete", "mercadinho", "generico", null, undefined, "sumiu"]) {
      assert.deepEqual(customerWords(niche), { tab: "Compras", count: "Número de compras", last: "Última compra", plural: "compras", servicesNote: null }, String(niche));
    }
  });
});

describe("palavras de venda e orçamento por ramo (PR 1 das pendências)", () => {
  it("padaria chama o orçamento de encomenda; os demais seguem orçamento", async () => {
    const { quoteWord } = await import("../../src/config/niche-labels.ts");
    assert.deepEqual([quoteWord("padaria").noun, quoteWord("padaria").a, quoteWord("padaria").Plural], ["encomenda", "a", "Encomendas"]);
    assert.deepEqual([quoteWord("generico").noun, quoteWord("generico").a], ["orçamento", "o"]);
  });

  it("caixa troca só a palavra venda na tela", async () => {
    const { cashOriginLabel, cashDescriptionLabel } = await import("../../src/lib/cash-register/origin.ts");
    assert.equal(cashOriginLabel("Pagamento de venda", "pedido"), "Pagamento de pedido");
    assert.equal(cashOriginLabel("Pagamento de venda"), "Pagamento de venda");
    assert.equal(cashDescriptionLabel("Estorno de pagamento de venda — 40058318", "atendimento"), "Estorno de pagamento de atendimento — 40058318");
    assert.equal(cashDescriptionLabel("Troco inicial", "pedido"), "Troco inicial");
  });
});

describe("abas que dependem de módulo (PR 2 das pendências)", () => {
  it("ficha do cliente esconde Pacotes, Serviços, Anamnese e Fidelidade sem o módulo", async () => {
    const { hiddenCustomerTabs } = await import("../../src/config/niches.ts");
    assert.deepEqual(hiddenCustomerTabs([]), []);
    assert.deepEqual(hiddenCustomerTabs(undefined), []);
    assert.deepEqual(hiddenCustomerTabs(["servicos", "agenda", "fidelidade"]), ["pacotes", "servicos", "anamnese", "fidelidade"]);
    assert.deepEqual(hiddenCustomerTabs(["agenda"]), ["anamnese"]);
  });

  it("relatórios escondem Agenda, Orçamentos e Comissão sem o módulo", async () => {
    const { hiddenReportTabs } = await import("../../src/lib/reports/people.ts");
    assert.deepEqual(hiddenReportTabs([]), []);
    assert.deepEqual(hiddenReportTabs(["agenda", "orcamentos", "rh"]), ["agenda", "orcamentos", "comissao"]);
  });
});

describe("loja de roupas: peça nas telas de produto", () => {
  it("diz peça no feminino", () => {
    const w = nouns("loja_roupas");
    assert.equal(w.product, "peça");
    assert.equal(w.products, "peças");
    assert.deepEqual(productGender("loja_roupas"), { f: true, art: "a", newP: "Nova", noneP: "Nenhuma" });
    assert.equal(nicheTexts("loja_roupas").productsCount, "peça(s)");
  });

  it("os outros ramos seguem no masculino", () => {
    for (const niche of ["generico", "mercadinho", "construcao_civil", null]) {
      assert.deepEqual(productGender(niche), { f: false, art: "o", newP: "Novo", noneP: "Nenhum" }, String(niche));
    }
    assert.equal(nouns("mercadinho").product, "produto");
  });
});

describe("palavras da venda nos Relatórios, Início e Agenda", () => {
  const src = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

  it("Relatórios e Início usam a palavra do ramo, sem 'vendas' fixo", () => {
    const page = src("src/app/(app)/app/relatorios/page.tsx");
    assert.doesNotMatch(page, /vendas concluídas|ver vendas|Custo das vendas/);
    assert.match(page, /word\.sales/);
    assert.doesNotMatch(src("src/app/(app)/app/page.tsx"), /Ver vendas/);
    assert.doesNotMatch(src("src/components/app/report-sales.tsx"), /venda\(s\) concluída|Nenhuma venda/);
  });

  it("a Agenda cobra sem dizer 'venda' (serve a qualquer ramo)", () => {
    assert.doesNotMatch(src("src/components/app/agenda-action-forms.tsx"), /Gera a venda/);
  });

  it("concordância: atendimento (o), cobrança (a)", () => {
    assert.equal(`concluíd${nouns("lava_rapido").g}s`, "concluídos");
    assert.equal(`concluíd${nouns("construcao_civil").g}s`, "concluídas");
    assert.equal(`d${nouns("lava_rapido").g}s ${nouns("lava_rapido").sales}`, "dos atendimentos");
  });
});

describe("gráfico do Início", () => {
  it("o texto de cada dia usa a palavra do ramo", () => {
    const src = readFileSync(new URL("../../src/app/(app)/app/page.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(src, /"venda" : "vendas"/);
  });
});

describe("Agenda, Pacotes e orçamento: sem 'venda' fixa", () => {
  const src = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

  it("a janela do agendamento e a aba Pacotes usam a palavra do ramo", () => {
    assert.doesNotMatch(src("src/components/app/agenda-week-calendar.tsx"), /Ver a venda|>Venda</);
    assert.doesNotMatch(src("src/components/app/customer-packages-tab.tsx"), /Ver a venda/);
    assert.match(src("src/app/(app)/app/agenda/page.tsx"), /saleWord=\{nouns\(/);
  });

  it("serviço do orçamento vem com a unidade por extenso", () => {
    assert.doesNotMatch(src("src/components/app/quote-form.tsx"), /"serv"/);
  });
});

describe("sobras de 'venda' e 'produto' (revisão de 23/12)", () => {
  const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");

  it("Caixa troca a palavra também na descrição do pagamento", async () => {
    const { cashDescriptionLabel } = await import("../../src/lib/cash-register/origin.ts");
    assert.equal(cashDescriptionLabel("Pagamento de venda", "pedido"), "Pagamento de pedido");
    assert.equal(cashDescriptionLabel("Estorno de venda 40058318", "atendimento"), "Estorno de atendimento 40058318");
    assert.equal(cashDescriptionLabel("Pagamento de venda", "venda"), "Pagamento de venda");
    assert.equal(cashDescriptionLabel("Pagamento de fornecedor — Fulano", "pedido"), "Pagamento de fornecedor — Fulano");
  });

  it("histórico do Estoque usa a palavra do ramo, com o gênero certo", async () => {
    const { stockSourceLabel, stockReasonLabel } = await import("../../src/lib/products/stock-labels.ts");
    assert.equal(stockSourceLabel("sale"), "Venda");
    assert.equal(stockSourceLabel("sale_cancellation"), "Venda cancelada");
    assert.equal(stockSourceLabel("sale", nouns("lanchonete")), "Pedido");
    assert.equal(stockSourceLabel("sale_cancellation", nouns("lanchonete")), "Pedido cancelado");
    assert.equal(stockSourceLabel("sale_cancellation", nouns("construcao_civil")), "Cobrança cancelada");
    assert.equal(stockReasonLabel("sale_cancelled", nouns("estetica")), "Atendimento cancelado");
    assert.equal(stockReasonLabel("contagem de sábado", nouns("estetica")), "contagem de sábado");
  });

  it("item da compra: Insumo na comida, Material, Peça ou Produto", async () => {
    const { purchaseItemWord } = await import("../../src/config/niche-labels.ts");
    assert.deepEqual(["lanchonete", "acai", "padaria", "construcao_civil", "loja_roupas", "mercadinho", "generico", null].map(purchaseItemWord), ["Insumo", "Insumo", "Insumo", "Material", "Peça", "Produto", "Produto", "Produto"]);
  });

  it("atalho de produto e seletor de módulos seguem o ramo", () => {
    for (const file of ["src/components/app/quick-actions.tsx", "src/components/app/command-menu.tsx"]) {
      assert.match(read(file), /productGender\(niche\)\.newP\} \$\{nouns\(niche\)\.product\}/);
      assert.doesNotMatch(read(file), /label: "Novo produto"/);
    }
    assert.match(read("src/components/shared/module-picker.tsx"), /moduleName\(niche, `\/app\/\$\{id\}`, fallback\)/);
  });

  it("Relatórios, Fidelidade, Financeiro e ficha do cliente recebem as palavras do ramo", () => {
    const reports = read("src/app/(app)/app/relatorios/page.tsx");
    for (const tab of ["ReportCustomers", "ReportAgenda", "ReportQuotes", "ReportCommission"]) assert.match(reports, new RegExp(`<${tab} [^>]*words=\\{word\\}`));
    assert.match(read("src/app/(app)/app/fidelidade/page.tsx"), /<LoyaltySettingsForm [^>]*words=\{nouns\(current\.company\.niche\)\}/);
    assert.doesNotMatch(read("src/components/app/report-customers.tsx"), /Vendas sem cliente/);
    assert.doesNotMatch(read("src/app/(app)/app/financeiro/page.tsx"), /CMV estimado pelas vendas|Custo dos produtos/);
    assert.doesNotMatch(read("src/components/app/product-form.tsx"), /sobre a venda/);
  });
});
