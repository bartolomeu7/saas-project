import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  BUSINESS_REGIMES,
  NICHES,
  getNicheProfile,
  nicheFromBusinessType,
  onboardingStepPath,
  sortByShortcuts,
} from "../../src/config/niches.ts";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const menu = read("src/components/app/nav-items.ts");

describe("onboarding por ramo", () => {
  it("tem os oito ramos pedidos, sem slug repetido e no formato que o banco aceita", () => {
    const slugs = NICHES.map((n) => n.slug);
    assert.deepEqual([...slugs].sort(), ["acai", "estetica", "generico", "lanchonete", "lava_rapido", "loja_roupas", "mercadinho", "padaria"]);
    for (const slug of slugs) assert.match(slug, /^[a-z0-9_]{1,40}$/);
  });

  it("todo módulo citado existe no menu", () => {
    for (const niche of NICHES) {
      for (const id of [...niche.recommended_modules, ...niche.shortcut_order]) assert.ok(menu.includes(`"/app/${id}"`), `${niche.slug}: ${id}`);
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
