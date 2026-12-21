import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  BUSINESS_REGIMES,
  NICHES,
  OPTIONAL_MODULES,
  defaultModules,
  disabledModules,
  toggleModule,
  usesVehicles,
  getNicheProfile,
  nicheFromBusinessType,
  onboardingStepPath,
  sortByShortcuts,
} from "../../src/config/niches.ts";

const { normalizePlate, plateSearchTerm } = await import("../../src/lib/customers/plate.ts");
const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const menu = read("src/components/app/nav-items.ts");

describe("onboarding por ramo", () => {
  it("tem os ramos pedidos, sem slug repetido e no formato que o banco aceita", () => {
    const slugs = NICHES.map((n) => n.slug);
    assert.deepEqual([...slugs].sort(), ["acai", "construcao_civil", "estetica", "estetica_automotiva", "generico", "lanchonete", "lava_rapido", "loja_roupas", "mercadinho", "padaria"]);
    for (const slug of slugs) assert.match(slug, /^[a-z0-9_]{1,40}$/);
  });

  it("todo módulo citado existe no menu", () => {
    for (const niche of NICHES) {
      for (const id of [...niche.recommended_modules, ...niche.extra_modules, ...niche.shortcut_order]) assert.ok(menu.includes(`"/app/${id}"`), `${niche.slug}: ${id}`);
      for (const id of niche.recommended_modules) assert.ok(niche.shortcut_order.includes(id), `${niche.slug}: ${id} recomendado fora dos atalhos`);
    }
  });

  it("ramo removido, vazio ou inválido cai no genérico, que não muda o painel", () => {
    for (const slug of ["sumiu", "", null, undefined]) assert.equal(getNicheProfile(slug).slug, "generico");
    const generic = getNicheProfile("generico");
    assert.deepEqual([generic.recommended_modules, generic.welcome_title, generic.welcome_subtitle], [[], "", ""]);
  });

  it("retoma na tela que falta e sugere o ramo pelo segmento", () => {
    assert.equal(onboardingStepPath({ business_regime: "nao_informado" }), "/onboarding/tipo-empresa");
    assert.equal(onboardingStepPath({ business_regime: "mei" }), "/onboarding/ramo");
    assert.equal(nicheFromBusinessType("snack_bar"), "lanchonete");
    assert.equal(nicheFromBusinessType("other"), null);
    assert.equal(nicheFromBusinessType("automotive_detailing"), "estetica_automotiva");
  });

  it("ordena os atalhos pelo ramo e deixa o resto no fim", () => {
    assert.deepEqual(sortByShortcuts(["clientes", "produtos", "vendas"], (id) => id, ["vendas"]), ["vendas", "clientes", "produtos"]);
  });

  it("banco e código aceitam os mesmos tipos de empresa, e empresa antiga não é forçada", () => {
    const sql = read("supabase/migrations/20261211000000_company_niche_onboarding.sql");
    for (const regime of BUSINESS_REGIMES) assert.ok(sql.includes(`'${regime.value}'`), regime.value);
    assert.match(sql, /onboarding_completed boolean not null default true;[\s\S]*alter column onboarding_completed set default false;/);
  });

  it("o app só força quem ainda não concluiu e pode editar a empresa", () => {
    assert.match(read("src/app/(app)/layout.tsx"), /onboarding_completed === false && canEditCompany\(current\.role\)/);
  });
});

describe("módulos por ramo", () => {
  const ids = OPTIONAL_MODULES.map((m) => m.id);

  it("os desligáveis existem no menu com o mesmo nome, e os essenciais ficam de fora da lista", () => {
    for (const { id, label } of OPTIONAL_MODULES) assert.ok(menu.includes(`label: "${label}", href: "/app/${id}"`), id);
    for (const fixed of ["clientes", "vendas", "financeiro", "relatorios", "equipe", "assinatura", "configuracoes"]) assert.ok(!ids.includes(fixed), fixed);
  });

  it("o padrão de cada ramo já vem com as dependências", () => {
    for (const niche of NICHES) {
      const on = defaultModules(niche);
      assert.deepEqual(disabledModules(on), ids.filter((id) => !on.includes(id)), niche.slug);
    }
  });

  it("genérico liga tudo; os ramos desligam o que não usam", () => {
    assert.deepEqual(defaultModules(getNicheProfile("generico")), ids);
    assert.ok(!defaultModules(getNicheProfile("padaria")).includes("agenda"));
    assert.ok(!defaultModules(getNicheProfile("lava_rapido")).includes("compras"));
    assert.ok(defaultModules(getNicheProfile("estetica_automotiva")).includes("orcamentos"));
  });

  it("marcar um liga o que ele precisa e ignora o que não existe", () => {
    assert.deepEqual(ids.filter((id) => !disabledModules(["chat", "xyz"]).includes(id)), ["servicos", "agenda", "chat"]);
    assert.deepEqual(ids.filter((id) => !disabledModules(["compras"]).includes(id)), ["produtos", "fornecedores", "compras"]);
    assert.deepEqual(disabledModules([]), ids);
  });

  it("desmarcar um desliga quem depende dele; marcar liga o que precisa", () => {
    assert.deepEqual(toggleModule(["servicos", "chat", "caixa"], "agenda", false), ["servicos", "caixa"]);
    assert.deepEqual(toggleModule(["estoque", "fornecedores", "compras"], "produtos", false), ["fornecedores"]);
    assert.deepEqual(toggleModule(["caixa"], "chat", true), ["caixa", "servicos", "agenda", "chat"]);
  });
});

describe("veículos do cliente", () => {
  it("a placa é guardada sem traço e a busca só tenta o que parece placa", () => {
    assert.equal(normalizePlate(" abc-1d23 "), "ABC1D23");
    assert.equal(plateSearchTerm("1d23"), "1D23");
    for (const term of ["maria", "ab", "11999998888", ""]) assert.equal(plateSearchTerm(term), null, term);
  });

  it("aparece só nos ramos automotivos", () => {
    assert.ok(usesVehicles({ niche: "lava_rapido", business_type: "other" }));
    assert.ok(usesVehicles({ niche: "generico", business_type: "car_wash" }));
    assert.ok(!usesVehicles({ niche: "padaria", business_type: "bakery" }));
  });
});
