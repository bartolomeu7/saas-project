import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ITEM_NOTE_MAX, orderMessage, parseCart } from "../../src/lib/catalog/order.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ID = "cacacaca-2000-0000-0000-000000000001";
const cart = (...items) => JSON.stringify(items);

describe("Observação por item: carrinho do catálogo", () => {
  it("o limite é de 120 caracteres", () => {
    assert.equal(ITEM_NOTE_MAX, 120);
  });

  it("a observação passa limpa; vazia some", () => {
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 2, note: "  sem cebola  " })), [{ product_id: ID, quantity: 2, note: "sem cebola" }]);
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 1, note: "   " })), [{ product_id: ID, quantity: 1 }]);
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 1 })), [{ product_id: ID, quantity: 1 }]);
    assert.deepEqual(parseCart(cart({ product_id: ID, quantity: 1, note: 5 })), [{ product_id: ID, quantity: 1 }]);
  });

  it("observação acima do limite derruba o pedido; no limite passa", () => {
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, note: "a".repeat(121) })), null);
    assert.equal(parseCart(cart({ product_id: ID, quantity: 1, note: "a".repeat(120) }))?.[0].note.length, 120);
  });

  it("a mensagem do WhatsApp mostra a observação logo abaixo do item", () => {
    const order = {
      number: 7, company: "Lanchonete", name: "Maria", phone: "5511988887777",
      address: { street: "Rua A", number: "1", neighborhood: "Centro" },
      items: [{ name: "X-Burger", quantity: 2, unit_price: 20, note: "sem cebola" }, { name: "Suco", quantity: 1, unit_price: 8 }],
      delivery_type: "disabled", delivery_fee: 0, total: 48, payment_method: "pix",
    };
    const lines = orderMessage(order).split("\n");
    const at = lines.findIndex((line) => line.includes("2x X-Burger"));
    assert.match(lines[at + 1], /Obs\.: sem cebola/);
    assert.match(lines[at + 2], /1x Suco/);
    assert.equal(lines.filter((line) => line.includes("Obs.")).length, 1);
  });
});

describe("Observação por item: banco", () => {
  const up = read("supabase/migrations/20261224000000_observacao_por_item.sql");
  const down = read("supabase/rollback/20261224000000_observacao_por_item.down.sql");

  it("cria a coluna opcional com limite nas duas tabelas e libera o UPDATE da observação da venda", () => {
    assert.match(up, /alter table public\.sale_items add column note text check \(note is null or char_length\(note\) <= 120\)/);
    assert.match(up, /alter table public\.catalog_order_items add column note text check \(note is null or char_length\(note\) <= 120\)/);
    assert.match(up, /grant update \(note\) on public\.sale_items to authenticated/);
  });

  it("a função pública limpa a observação, confere o limite e só junta linhas com a mesma observação", () => {
    assert.match(up, /char_length\(btrim\(regexp_replace\(regexp_replace\(coalesce\(e ->> 'note', ''\)[^\n]*\) > 120/);
    assert.match(up, /nullif\(btrim\([^\n]*\), ''\) as note/);
    assert.match(up, /group by 1, 2/);
    assert.match(up, /over \(partition by \(e ->> 'product_id'\)::uuid\) as product_total/);
    assert.match(up, /d\.product_total <= 99/);
    assert.doesNotMatch(up, /d\.quantity <= 99/);
    assert.match(up, /'note', d\.note\) order by p\.name, d\.note/);
    assert.match(up, /unit_price, note\)/);
  });

  it("tem script de volta que devolve a função e tira as colunas", () => {
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_order/);
    assert.doesNotMatch(down, /d\.note/);
    assert.match(down, /drop column if exists note/);
    assert.match(down, /revoke update \(note\) on public\.sale_items from authenticated/);
  });

  it("o teste SQL do catálogo cobre a observação", () => {
    const sql = read("tests/sql/public_catalog.sql");
    assert.match(sql, /observacoes diferentes ficam separadas/);
    assert.match(sql, /observacao com 121 caracteres e recusada/);
    assert.match(sql, /funcionario grava a observacao do item/);
  });
});

describe("Observação por item: telas e ações", () => {
  it("a venda grava a observação junto de quantidade e desconto (vazio apaga) e mostra depois de concluída", () => {
    assert.match(read("src/lib/validations/sale.ts"), /note: optionalCleanText\(120\)/);
    const actions = read("src/lib/sales/actions.ts");
    assert.match(actions, /note: formData\.get\("note"\) \?\? undefined/);
    assert.match(actions, /note: parsed\.data\.note,/);
    const table = read("src/components/app/sale-items-table.tsx");
    assert.match(table, /formData\.set\("note", note\)/);
    assert.match(table, /Observação \(ex\.: sem cebola\)/);
    assert.match(table, /Obs\.: \{item\.note\}/);
  });

  it("o catálogo manda a observação por produto e o painel de pedidos mostra", () => {
    const store = read("src/components/catalog/catalog-store.tsx");
    assert.match(store, /note: notes\[line\.id\] \?\? ""/);
    assert.match(store, /maxLength=\{ITEM_NOTE_MAX\}/);
    assert.match(read("src/lib/catalog/queries.ts"), /catalog_order_items\(id,name,unit,quantity,unit_price,note\)/);
    assert.match(read("src/app/(app)/app/pedidos/page.tsx"), /Obs\.: \{item\.note\}/);
  });
});
