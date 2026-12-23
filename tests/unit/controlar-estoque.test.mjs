import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getStockLevel, STOCK_LEVEL_LABELS } from "../../src/types/product.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const MIGRATION = "supabase/migrations/20261223000000_controlar_estoque.sql";
const ROLLBACK = "supabase/rollback/20261223000000_controlar_estoque.down.sql";

describe("Controlar estoque por produto: nível de estoque", () => {
  it("produto que não controla fica 'sem controle', mesmo com saldo zero", () => {
    assert.equal(getStockLevel({ stock_quantity: 0, minimum_stock: 5, tracks_stock: false }), "untracked");
    assert.equal(getStockLevel({ stock_quantity: 99, minimum_stock: 5, tracks_stock: false }), "untracked");
    assert.equal(STOCK_LEVEL_LABELS.untracked, "Sem controle");
  });

  it("quem controla (ou não informa o campo) continua com as faixas de sempre", () => {
    assert.equal(getStockLevel({ stock_quantity: 0, minimum_stock: 5, tracks_stock: true }), "out");
    assert.equal(getStockLevel({ stock_quantity: 3, minimum_stock: 5 }), "low");
    assert.equal(getStockLevel({ stock_quantity: 9, minimum_stock: 5, tracks_stock: true }), "normal");
  });
});

describe("Controlar estoque por produto: banco", () => {
  const up = read(MIGRATION);
  const down = read(ROLLBACK);

  it("cria a coluna ligada por padrão e libera o UPDATE por coluna (inclusive show_in_catalog)", () => {
    assert.match(up, /add column tracks_stock boolean not null default true/);
    assert.match(up, /grant update \(show_in_catalog, tracks_stock\) on public\.products to authenticated/);
  });

  it("concluir só baixa quem controla e cancelar só devolve o que a conclusão baixou", () => {
    assert.match(up, /left join public\.products p on p\.id=si\.product_id and p\.company_id=v_sale\.company_id/);
    assert.match(up, /coalesce\(p\.tracks_stock, true\)/);
    assert.match(up, /m\.company_id=v_sale\.company_id and m\.reference_id=p_sale_id and m\.product_id=si\.product_id and m\.source='sale'/);
    assert.equal((up.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length, 2);
  });

  it("só owner/admin mudam o controle (trigger no banco, como no preço/custo)", () => {
    assert.match(up, /create trigger products_guard_tracks_stock before insert or update of tracks_stock/);
    assert.match(up, /v_role is null or v_role = 'employee'/);
    assert.match(down, /drop trigger if exists products_guard_tracks_stock/);
    assert.match(down, /drop function if exists public\.guard_tracks_stock_change/);
  });

  it("tem script de volta que devolve as duas funções e tira a coluna", () => {
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.complete_sale/);
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.cancel_sale/);
    assert.match(down, /drop column if exists tracks_stock/);
  });

  it("existe o teste SQL da regra", () => {
    assert.match(read("tests/sql/controlar_estoque.sql"), /passou a controlar depois/);
  });
});

describe("Controlar estoque por produto: telas e ações", () => {
  it("o cadastro grava tracksStock só para quem pode (stock.adjust) e registra a mudança no histórico", () => {
    const actions = read("src/lib/products/actions.ts");
    assert.match(actions, /const tracksStock = !addon\?\.is_addon && \(!canControlStock \|\| formData\.get\("tracksStock"\) === "on"\)/);
    assert.match(actions, /\.\.\.\(canControlStock \? \{ tracks_stock: tracksStock \} : \{\}\)/);
    assert.match(actions, /tracks_stock: \{ from: previousTracksStock, to: tracksStock \}/);
    assert.match(actions, /não controla estoque/);
  });

  it("o formulário tem a caixa 'Controlar estoque' ligada por padrão", () => {
    const form = read("src/components/app/product-form.tsx");
    assert.match(form, /name="tracksStock"/);
    assert.match(form, /defaultValues\?\.tracks_stock \?\? true/);
    assert.match(form, /\{canControlStock && \(/);
  });

  it("a venda não confere saldo de produto sem controle (adicionar e alterar item)", () => {
    const sales = read("src/lib/sales/actions.ts");
    assert.match(sales, /product\.tracks_stock && parsed\.data\.quantity \+ inSale > product\.stock_quantity/);
    assert.match(sales, /product\?\.tracks_stock && parsed\.data\.quantity \+ inOtherLines > product\.stock_quantity/);
  });

  it("o seletor de produto não bloqueia nem mostra saldo de quem não controla", () => {
    const picker = read("src/components/app/product-picker.tsx");
    assert.match(picker, /product\.tracks_stock && product\.stock_quantity <= 0/);
    assert.match(read("src/lib/sales/queries.ts"), /stock_quantity, tracks_stock, unit/);
  });

  it("alertas de estoque lêem tracks_stock (relatório e contagem da lista de produtos)", () => {
    assert.match(read("src/lib/reports/queries.ts"), /stock_quantity, minimum_stock, tracks_stock/);
    assert.match(read("src/lib/products/queries.ts"), /stock_quantity, minimum_stock, tracks_stock/);
  });
});
