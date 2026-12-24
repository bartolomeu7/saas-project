import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { cartKey, MAX_ADDONS, orderMessage, parseCart } from "../../src/lib/catalog/order.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ID = "cacacaca-2000-0000-0000-000000000006";
const A = "cacacaca-2000-0000-0000-000000000007";
const B = "cacacaca-2000-0000-0000-000000000008";
const cart = (...items) => JSON.stringify(items);

describe("Adicionais no catálogo: carrinho", () => {
  it("o limite é de 8 adicionais por item", () => {
    assert.equal(MAX_ADDONS, 8);
  });

  it("a linha é o produto com os mesmos adicionais, em qualquer ordem", () => {
    assert.equal(cartKey(ID, [A, B]), cartKey(ID, [B, A]));
    assert.notEqual(cartKey(ID, [A]), cartKey(ID, []));
    assert.notEqual(cartKey(ID, [A]), cartKey("outro", [A]));
    assert.equal(cartKey(ID, []), `${ID}|`);
  });

  it("parseCart leva os códigos dos adicionais e o preço visto (só para o banco recusar tela velha, nunca para cobrar)", () => {
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 1, addons: [A, B], price: 0, unit_price: 1, total: 1 })), [{ product_id: ID, quantity: 1, addons: [A, B], price: 0 }]);
  });

  it("sem adicionais (ausente ou lista vazia) o item fica como antes", () => {
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 2 })), [{ product_id: ID, quantity: 2 }]);
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 2, addons: [] })), [{ product_id: ID, quantity: 2 }]);
  });

  it("recusa adicionais que não são lista de textos ou passam de 8", () => {
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, addons: "granola" })), null);
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, addons: null })), null);
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, addons: [5] })), null);
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, addons: Array(9).fill(A) })), null);
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, addons: Array(8).fill(A) }))?.[0].addons.length, 8);
  });

  it("o texto do WhatsApp já traz o nome com os adicionais e o preço somado", () => {
    const text = orderMessage({
      number: 7, company: "Açaí Bom", name: "Maria", phone: "5511988887777",
      address: { street: "Rua A", number: "1", neighborhood: "Centro" },
      items: [{ name: "Açaí 500ml + Granola", quantity: 2, unit_price: 22 }],
      delivery_type: "disabled", delivery_fee: 0, total: 44, payment_method: "pix",
    });
    assert.match(text, /• 2x Açaí 500ml \+ Granola - R\$\s44,00/);
  });
});

describe("Adicionais no catálogo: migration, volta e código", () => {
  const sql = read("supabase/migrations/20261226000000_adicionais_catalogo.sql");
  const down = read("supabase/rollback/20261226000000_adicionais_catalogo.down.sql");

  it("troca as duas funções e não cria tabela nem coluna", () => {
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.public_catalog_order/);
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.public_catalog_info/);
    assert.doesNotMatch(sql, /create table|alter table|grant |revoke /i);
  });

  it("o banco confere o adicional: da empresa, ativo, marcado, à mostra e com preço", () => {
    assert.match(sql, /a\.company_id = v_set\.company_id and a\.status = 'active' and a\.is_addon and a\.show_in_catalog and a\.sale_price > 0/);
    assert.match(sql, /not p\.is_addon/);
    assert.match(sql, /cardinality\(d\.addon_ids\) = 0 or p\.accepts_addons/);
    assert.match(sql, /ad\.n = cardinality\(d\.addon_ids\)/);
    assert.match(sql, /jsonb_array_length\(e -> 'addons'\) > 8/);
  });

  it("o preço do item vem do cadastro (base + adicionais) e o teto de 99 continua", () => {
    assert.match(sql, /round\(p\.sale_price, 2\) \+ ad\.total/);
    assert.match(sql, /d\.product_total <= 99/);
    assert.match(sql, /partition by product_id/);
  });

  it("a vitrine esconde os adicionais da lista e manda a lista deles sem custo", () => {
    assert.match(sql, /p\.sale_price > 0 and not p\.is_addon/);
    assert.match(sql, /'accepts_addons', p\.accepts_addons/);
    const addons = sql.split("'addons', (select")[1].split("limit 60")[0];
    assert.doesNotMatch(addons, /cost/);
    assert.match(addons, /round\(a\.sale_price, 2\) as price/);
  });

  it("a volta devolve as duas funções e não mexe em tabela", () => {
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_order/);
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_info/);
    assert.doesNotMatch(down, /addon/);
    assert.doesNotMatch(down, /drop |alter table/i);
  });

  it("o servidor repassa os adicionais e a loja manda só códigos", () => {
    assert.match(read("src/lib/catalog/actions.ts"), /parseCart\(text\(formData\.get\("items"\)\)\)/);
    const store = read("src/components/catalog/catalog-store.tsx");
    assert.match(store, /addons: line\.addonIds/);
    assert.match(store, /product_id: line\.productId/);
    // o preço que sai do navegador é só o "visto" (o banco recusa se subiu); nada de valor total ou preço de linha para cobrar
    assert.doesNotMatch(store, /unit_price|total: line/);
    assert.match(store, /price: line\.unit/);
    assert.match(store, /accepts_addons && info\.addons\.length > 0/);
    // sem min-w-0 a lista de adicionais passa da borda do cartão em tela de celular
    assert.match(store, /<fieldset className="grid min-w-0 gap-2 rounded-md border p-2">/);
  });
});
