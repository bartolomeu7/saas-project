import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MAX_ADDONS, withAddons } from "../../src/lib/sales/addons.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const acai = { name: "Açaí 500ml", sale_price: 22, cost_price: 8 };
const granola = { name: "Granola", sale_price: 2, cost_price: 0.5 };
const ninho = { name: "Leite ninho", sale_price: 3.5, cost_price: 1.25 };

describe("Adicionais no balcão: conta da linha", () => {
  it("soma preço e custo dos adicionais e escreve todos na descrição", () => {
    assert.deepEqual(withAddons(acai, [granola, ninho]), { description: "Açaí 500ml + Granola + Leite ninho", unitPrice: 27.5, unitCost: 9.75 });
  });

  it("sem adicionais a linha é o próprio produto", () => {
    assert.deepEqual(withAddons(acai, []), { description: "Açaí 500ml", unitPrice: 22, unitCost: 8 });
  });

  it("não deixa sobra de ponto flutuante (0,1 + 0,2)", () => {
    const r = withAddons({ name: "A", sale_price: 0.1, cost_price: 0 }, [{ name: "B", sale_price: 0.2, cost_price: 0 }]);
    assert.equal(r.unitPrice, 0.3);
  });

  it("aceita preço e custo vindos como texto (numeric do banco)", () => {
    assert.equal(withAddons({ name: "A", sale_price: "10.00", cost_price: "4.00" }, [{ name: "B", sale_price: "1.50", cost_price: "0.50" }]).unitPrice, 11.5);
  });

  it(`recusa mais de ${MAX_ADDONS} adicionais`, () => {
    assert.ok("error" in withAddons(acai, Array(MAX_ADDONS + 1).fill(granola)));
    assert.ok(!("error" in withAddons(acai, Array(MAX_ADDONS).fill(granola))));
  });

  it("recusa descrição acima de 200 caracteres (limite da linha de venda)", () => {
    const longo = { name: "X".repeat(30), sale_price: 1, cost_price: 0 };
    assert.ok("error" in withAddons(acai, Array(7).fill(longo)));
  });
});

describe("Adicionais no balcão: servidor", () => {
  const actions = read("src/lib/sales/actions.ts");

  it("o navegador só manda os ids; preço, custo e nome vêm do cadastro da empresa", () => {
    assert.match(actions, /addonIds: formData\.getAll\("addonIds"\)/);
    const block = actions.slice(actions.indexOf("const addonIds = [...new Set(parsed.data.addonIds)]"));
    assert.match(block, /\.in\("id", addonIds\)\s*\.eq\("company_id", current\.company\.id\)\s*\.eq\("is_addon", true\)\s*\.eq\("tracks_stock", false\)[^\n]*\s*\.eq\("status", "active"\)/);
    assert.match(block, /addons\.length !== addonIds\.length/);
    assert.match(block, /!product\.accepts_addons/);
    assert.match(block, /withAddons\(product,/);
  });

  it("ler o mesmo produto de novo só soma em linha igual e sem observação", () => {
    assert.match(actions, /\.eq\("description", description\)\s*\.is\("note", null\)\s*\.eq\("discount_amount", 0\)/);
  });

  it("o schema limita a 8 adicionais e exige uuid", () => {
    assert.match(read("src/lib/validations/sale.ts"), /addonIds: z\.array\(z\.string\(\)\.uuid\([^)]*\)\)\.max\(8,/);
  });

  it("a lista de adicionais não leva o custo ao navegador", () => {
    const queries = read("src/lib/sales/queries.ts");
    const fn = queries.slice(queries.indexOf("export async function listAddonsForSale"));
    assert.match(fn.slice(0, 500), /\.select\("id, name, sale_price"\)/);
    assert.match(fn.slice(0, 600), /\.eq\("tracks_stock", false\)/);
    assert.doesNotMatch(fn.slice(0, 500), /cost_price/);
  });
});

describe("Adicionais: cadastro do produto e banco", () => {
  it("o formulário tem uma escolha só (comum, aceita, é adicional) e a ação grava os dois marcadores", () => {
    const form = read("src/components/app/product-form.tsx");
    assert.match(form, /name="addonRole"/);
    assert.match(form, /<option value="accepts">/);
    assert.match(form, /<option value="addon">/);
    const actions = read("src/lib/products/actions.ts");
    assert.match(actions, /is_addon: role === "addon", accepts_addons: role === "accepts"/);
    assert.equal((actions.match(/\.\.\.addon,/g) ?? []).length, 2);
  });

  it("só owner/admin definem o papel; sem o campo no formulário nada é apagado; adicional força sem controle de estoque", () => {
    const actions = read("src/lib/products/actions.ts");
    assert.match(actions, /if \(!canSet \|\| !formData\.has\("addonRole"\)\) return null;/);
    assert.equal((actions.match(/addonFlags\(formData, canControlStock\)/g) ?? []).length, 2);
    assert.equal((actions.match(/!addon\?\.is_addon/g) ?? []).length, 2);
    const form = read("src/components/app/product-form.tsx");
    assert.match(form, /\{canControlStock && \(\s*<div[^>]*>\s*<Label htmlFor="addonRole">/);
    assert.match(form, /const stockOn = tracksStock && addonRole !== "addon"/);
  });

  it("migration cria os marcadores, a regra de um só papel e o grant; tem script de volta", () => {
    const up = read("supabase/migrations/20261225000000_adicionais_produto.sql");
    assert.match(up, /add column is_addon boolean not null default false/);
    assert.match(up, /add column accepts_addons boolean not null default false/);
    assert.match(up, /check \(not \(is_addon and accepts_addons\)\)/);
    assert.match(up, /products_addon_no_stock_control check \(not \(is_addon and tracks_stock\)\)/);
    assert.match(up, /grant update \(is_addon, accepts_addons\) on public\.products to authenticated/);
    const down = read("supabase/rollback/20261225000000_adicionais_produto.down.sql");
    assert.match(down, /revoke update \(is_addon, accepts_addons\)/);
    assert.match(down, /drop constraint if exists products_addon_no_stock_control/);
    assert.match(down, /drop column if exists is_addon/);
    assert.match(down, /drop column if exists accepts_addons/);
  });

  it("a lista de adicionais aparece na linha do produto e leitor de código não pula a escolha", () => {
    const picker = read("src/components/app/product-picker.tsx");
    assert.match(picker, /formData\.append\("addonIds", id\)/);
    assert.match(picker, /only\.accepts_addons/);
    assert.match(picker, /product\.accepts_addons \? addons : \[\]/);
  });
});
