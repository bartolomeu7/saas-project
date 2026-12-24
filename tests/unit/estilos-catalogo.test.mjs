import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { NICHES } from "../../src/config/niches.ts";
import { catalogLayout, sectionOf } from "../../src/lib/catalog/order.ts";
import { CATALOG_STYLES, catalogStyle, coverBackground, styledLayout, styleVars, swatchBackground } from "../../src/lib/catalog/styles.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261227000000_catalog_style.sql");
const down = read("supabase/rollback/20261227000000_catalog_style.down.sql");

describe("Estilos do catálogo: regras", () => {
  it("os ids do código são exatamente os que o banco aceita (coluna e função de salvar)", () => {
    const ids = CATALOG_STYLES.map((style) => style.id);
    assert.equal(new Set(ids).size, ids.length);
    const lists = [...sql.matchAll(/style (?:is null or style )?(?:not )?in \(([^)]*)\)/g)].map((match) => [...match[1].matchAll(/'([a-z_]+)'/g)].map((id) => id[1]));
    assert.equal(lists.length, 2, "check da coluna e validação da função");
    for (const list of lists) assert.deepEqual(list, ids);
  });

  it("sem escolha, o estilo é o do ramo; id desconhecido ou ramo sem estilo cai no padrão", () => {
    const expected = { acai: "acai", lanchonete: "lanchonete", padaria: "padaria", mercadinho: "mercadinho", loja_roupas: "roupas", estetica: "salao", lava_rapido: "lava_rapido", estetica_automotiva: "automotiva", construcao_civil: "construcao", generico: "generico" };
    for (const niche of NICHES) assert.equal(catalogStyle(null, niche.slug).id, expected[niche.slug], niche.slug);
    assert.equal(Object.keys(expected).length, NICHES.length, "todo ramo do sistema tem estilo");
    for (const [id, niche] of [[null, null], [null, "generico"], ["nao-existe", null], ["toString", null]]) assert.equal(catalogStyle(id, niche).id, "generico", String(id));
    assert.equal(catalogStyle("pizzaria", "acai").id, "pizzaria", "a escolha da loja vale mais que o ramo");
  });

  it("estilo muda as seções só quando tem as suas; as palavras (serviço) seguem o ramo", () => {
    assert.deepEqual(styledLayout("lanchonete", catalogStyle(null, "lanchonete")), catalogLayout("lanchonete"));
    assert.deepEqual(styledLayout("lanchonete", catalogStyle("hamburgueria", "lanchonete")).sections, ["Hambúrgueres", "Combos", "Porções", "Bebidas", "Sobremesas", "Adicionais"]);
    assert.equal(styledLayout("estetica_automotiva", catalogStyle("pizzaria", null)).service, true);
    // categoria "Pizza"/"Bebida" cai na seção certa; o resto vai para a primeira
    const { sections } = styledLayout("lanchonete", catalogStyle("pizzaria", null));
    assert.equal(sectionOf("Pizza", sections), "Pizzas");
    assert.equal(sectionOf("bebida", sections), "Bebidas");
    assert.equal(sectionOf("Lanches", sections), "Pizzas");
  });

  it("cores: destaque claro (texto escuro por cima), variáveis do tema e capa preenchidos", () => {
    for (const style of CATALOG_STYLES) {
      for (const [h, s, l] of [style.accent, style.accent2]) {
        assert.ok(h >= 0 && h <= 360 && s >= 0 && s <= 100 && l >= 50 && l <= 90, `${style.id}: ${h} ${s} ${l}`);
      }
      const vars = styleVars(style);
      assert.match(vars["--primary"], /^\d+ \d+% \d+%$/);
      assert.match(vars["--primary-solid-hover"], /^\d+ \d+% \d+%$/);
      assert.equal(vars["--on-accent"], "222 47% 8%");
      assert.match(coverBackground(style), /radial-gradient/);
      assert.match(swatchBackground(style, 0.25), /\/ 0\.25\)/);
      assert.ok(style.emoji.length > 0 && style.label.length > 0);
    }
  });
});

describe("Estilos do catálogo: banco, tela e volta", () => {
  it("coluna opcional com check, vitrine devolve o estilo e salvar o aceita, sem apagar o que já existe", () => {
    assert.match(sql, /add column style text check \(style is null or style in \(/);
    assert.match(sql, /'style', v_set\.style,/);
    assert.match(sql, /p_style text default null/);
    assert.match(sql, /raise exception 'Estilo da loja inválido\.'/);
    assert.match(sql, /style = excluded\.style/);
    assert.match(sql, /grant execute on function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text\) to authenticated, service_role;/);
    assert.match(sql, /revoke all on function public\.save_catalog_settings\([^)]*\) from public, anon;/);
    assert.doesNotMatch(sql, /drop table|drop column|truncate/i);
  });

  it("a volta devolve as duas funções antigas e tira a coluna", () => {
    assert.ok(existsSync(new URL("../../supabase/rollback/20261227000000_catalog_style.down.sql", import.meta.url)));
    assert.match(down, /drop function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text\)/);
    assert.match(down, /create or replace function public\.save_catalog_settings\(/);
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_info/);
    assert.match(down, /alter table public\.catalog_settings drop column style/);
    assert.doesNotMatch(down, /v_set\.style|p_style/);
    assert.match(down, /'addons', \(select/, "a vitrine antiga continua com os adicionais");
  });

  it("a tela manda o estilo, a loja usa as cores e o seletor mostra todos os estilos", () => {
    assert.match(read("src/lib/catalog/staff-actions.ts"), /p_style: text\(formData\.get\("style"\)\) \|\| null/);
    assert.match(read("src/lib/catalog/queries.ts"), /background_color,style,hours,accept_when_closed,min_order,payment_methods,eta_min,eta_max,show_address,updated_at/);
    const page = read("src/app/(public)/loja/[slug]/page.tsx");
    assert.match(page, /catalogStyle\(info\.style, niche\)/);
    assert.match(page, /\.\.\.styleVars\(style\)/);
    const form = read("src/components/catalog/catalog-settings-form.tsx");
    assert.match(form, /name="style" value=""/);
    assert.match(form, /CATALOG_STYLES\.map/);
    assert.match(read("src/app/globals.css"), /\.catalog-themed \.bg-primary-solid \{ color: hsl\(var\(--on-accent\)\); \}/);
  });

  it("a gaveta do produto abre dentro da loja, para herdar as cores, e o carrinho não perde o botão no celular", () => {
    const store = read("src/components/catalog/catalog-store.tsx");
    assert.match(store, /<DialogContent container=\{wrap\}/);
    assert.match(store, /ref=\{setWrap\}/);
    assert.match(store, /sticky bottom-3[^"]*lg:hidden/);
    assert.match(read("src/components/ui/dialog.tsx"), /<DialogPortal container=\{container\}>/);
  });
});
