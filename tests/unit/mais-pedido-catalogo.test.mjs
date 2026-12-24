import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const up = read("supabase/migrations/20261231020000_catalog_top_sellers.sql");
const down = read("supabase/rollback/20261231020000_catalog_top_sellers.down.sql");
const promo = read("supabase/migrations/20261231010000_catalog_promo.sql");
const fn = (sql) => sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.public_catalog_info"), sql.indexOf("$function$;", sql.indexOf("CREATE OR REPLACE FUNCTION public.public_catalog_info")) + "$function$;".length);

describe('Selo "Mais pedido": migration', () => {
  it("só troca a função da vitrine: sem tabela, coluna, índice nem permissão nova", () => {
    assert.equal((up.match(/create or replace function/gi) ?? []).length, 1);
    assert.doesNotMatch(up, /create table|alter table|add column|create index|create trigger|\bgrant\b|\brevoke\b/i);
    assert.match(up, /\nbegin;\n/);
    assert.match(up, /\ncommit;\n$/);
  });

  it("mantém a função fechada: SECURITY DEFINER e caminho de busca vazio", () => {
    assert.match(fn(up), /STABLE SECURITY DEFINER\s+SET search_path TO ''/);
  });

  it("a regra: 30 dias, pelo menos 5, 3 primeiros, mais de 3 produtos, uma vez por pedido", () => {
    const f = fn(up);
    assert.match(f, /o\.created_at >= now\(\) - interval '30 days'/);
    assert.match(f, /s\.sold_at >= now\(\) - interval '30 days'/);
    assert.match(f, /s\.status = 'completed'/);
    assert.match(f, /count\(distinct u\.ref\)/);
    assert.match(f, /c\.n >= 5/);
    assert.match(f, /order by c\.n desc, p\.name, p\.id\s+limit 3\) t/);
    assert.match(f, /\) > 3;/);
    assert.match(f, /'best_seller', p\.id = any\(v_top\)/);
  });

  it("só conta produto que aparece na vitrine (ativo, no catálogo, com preço, não adicional)", () => {
    const filtro = /p\.company_id = v_set\.company_id and p\.status = 'active' and p\.show_in_catalog and p\.sale_price > 0 and not p\.is_addon and c\.n >= 5/;
    assert.match(fn(up), filtro);
  });

  it("o resto da vitrine continua igual: toda linha da função antiga segue lá, na mesma ordem, e as novas são só do selo", () => {
    const antigas = fn(promo).split("\n");
    const novas = fn(up).split("\n");
    let i = 0;
    const extras = [];
    for (const linha of novas) {
      if (i < antigas.length && linha === antigas[i]) i += 1;
      else extras.push(linha);
    }
    assert.equal(i, antigas.length, `linha antiga perdida: ${antigas[i]}`);
    assert.ok(extras.some((linha) => linha.includes("best_seller")) && extras.some((linha) => linha.includes("v_top")));
  });
});

describe('Selo "Mais pedido": volta (.down.sql)', () => {
  it("devolve a vitrine EXATAMENTE como a da 4A (sem selo) e não apaga dado nenhum", () => {
    assert.equal(fn(down), fn(promo));
    assert.doesNotMatch(fn(down), /best_seller|v_top/);
    assert.doesNotMatch(down, /\bdrop\b|\bdelete\b|\btruncate\b|alter table/i);
    assert.match(down, /\nbegin;\n/);
    assert.match(down, /\ncommit;\n$/);
  });
});

describe('Selo "Mais pedido": loja pública', () => {
  const store = read("src/components/catalog/catalog-store.tsx");
  const types = read("src/lib/catalog/public.ts");

  it("o produto da vitrine traz best_seller como verdadeiro ou falso", () => {
    assert.match(types, /best_seller: boolean;/);
  });

  it("o selo aparece escrito, com a estrela só enfeite, e só para best_seller", () => {
    assert.match(store, /\{product\.best_seller \? <span [^>]*><Star aria-hidden="true" [^>]*\/>Mais pedido<\/span> : null\}/);
  });

  it("o selo não muda ordem, filtro nem seção: best_seller só aparece no selo", () => {
    assert.equal((store.match(/best_seller/g) ?? []).length, 2);
    assert.doesNotMatch(store, /\.sort\([^)]*best_seller|filter\([^)]*best_seller/);
  });

  it("o selo e o selo de promoção ficam empilhados no canto, sem um cobrir o outro", () => {
    assert.match(store, /absolute left-2 top-2 flex flex-col items-start gap-1/);
  });

  it("o dono não ganha chave nova: nada de best_seller nas telas do painel nem nas ações", () => {
    for (const path of ["src/components/app/product-form.tsx", "src/lib/products/actions.ts", "src/lib/catalog/actions.ts"]) {
      assert.doesNotMatch(read(path), /best_seller/, path);
    }
  });
});
