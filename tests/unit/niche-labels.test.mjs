import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { moduleName, nicheTexts } from "../../src/config/niche-labels.ts";
import { NICHES } from "../../src/config/niches.ts";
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

  it("os outros ramos continuam com os mesmos nomes e dicas de antes (foto congelada)", () => {
    for (const [slug, expected] of Object.entries(frozen)) {
      for (const item of items) assert.deepEqual(moduleName(slug, item.href, item.label), expected[item.href], `${slug} ${item.href}`);
      assert.deepEqual(nicheTexts(slug), {}, `${slug} não tem texto próprio de tela`);
    }
    assert.ok(!("lava_rapido" in frozen) && !("estetica_automotiva" in frozen));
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
    for (const slug of ["generico", "padaria", null, undefined, "sumiu"]) assert.deepEqual(nicheTexts(slug), {});
    const sale = read("src/config/sale-segments.ts");
    assert.match(sale, /nicheTexts\(niche\)\.newSaleLabel \?\? base\.newSaleLabel/);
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
