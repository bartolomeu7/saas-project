import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { moduleName } from "../../src/config/niche-labels.ts";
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
    assert.match(readFileSync(new URL("../../src/components/app/visible-nav.ts", import.meta.url), "utf8"), /\.\.\.item, \.\.\.moduleName\(niche, item\.href, item\.label\)/);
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
