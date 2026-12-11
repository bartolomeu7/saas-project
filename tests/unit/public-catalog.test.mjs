import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const { isCatalogSlug, suggestSlug, parseCart, orderMessage, whatsappLink, catalogError, CATALOG_ERRORS } = await import("../../src/lib/catalog/order.ts");
const read = (path) => readFileSync(path, "utf8");
const plain = (text) => text.replace(/\u00a0/g, " ");

describe("catálogo público: regras puras", () => {
  it("endereço: só minúsculas, números e hífen; a sugestão sai do nome da empresa", () => {
    assert.ok(isCatalogSlug("padaria-do-ze2"));
    for (const bad of ["ab", "Padaria", "a--b", "-abc", "abc/", 5]) assert.ok(!isCatalogSlug(bad), String(bad));
    assert.equal(suggestSlug("Padaria São João!"), "padaria-sao-joao");
    assert.equal(suggestSlug("Zé"), "loja-ze");
    assert.ok(isCatalogSlug(suggestSlug("***")));
  });

  it("carrinho: só id e quantidade inteira de 1 a 99", () => {
    assert.deepEqual(parseCart('[{"product_id":"x","quantity":2,"price":0}]'), [{ product_id: "x", quantity: 2 }]);
    for (const bad of ["", "{}", '[{"product_id":"x","quantity":0}]', '[{"product_id":"x","quantity":1.5}]', '[{"product_id":"x","quantity":100}]', "[null]"]) {
      assert.equal(parseCart(bad), null, bad);
    }
  });

  const order = {
    number: 7, company: "Padaria Boa", name: "Maria", phone: "5511988887777",
    address: { street: "Rua A", number: "10", neighborhood: "Centro", complement: "ap 2", reference: "" },
    items: [{ name: "Bolo", quantity: 2, unit_price: 25.5 }],
    delivery_type: "fixed", delivery_fee: 7.5, total: 58.5, payment_method: "cartao_entrega",
  };

  it("mensagem do WhatsApp no formato pedido, com itens, taxa, total e número", () => {
    const text = plain(orderMessage(order));
    for (const part of ["Novo pedido - Padaria Boa", "Cliente: Maria", "Telefone: 11988887777", "Endereço: Rua A, 10 - Centro (ap 2)", "- 2x Bolo - R$ 51,00", "Taxa de entrega: R$ 7,50", "Total: R$ 58,50", "Forma de pagamento: Cartão na entrega", "Pedido #7"]) {
      assert.ok(text.includes(part), part);
    }
    assert.ok(!plain(orderMessage({ ...order, delivery_type: "disabled", delivery_fee: 0 })).includes("Taxa de entrega"));
    assert.equal(whatsappLink("5511977776666", "a b&c"), "https://wa.me/5511977776666?text=a%20b%26c");
  });

  it("todo código de erro do banco tem mensagem", () => {
    const sql = read("supabase/migrations/20261214000000_public_catalog.sql");
    const codes = [...sql.matchAll(/'code', '([a-z_]+)'/g)].map((match) => match[1]);
    assert.ok(codes.length >= 6);
    for (const code of codes) assert.ok(CATALOG_ERRORS[code], code);
    assert.ok(catalogError("qualquer-outro").length > 10);
  });

  it("o visitante não executa nada no banco, o preço nunca vem do navegador e o som é um arquivo trocável", () => {
    const sql = read("supabase/migrations/20261214000000_public_catalog.sql");
    assert.match(sql, /revoke all on function public\.public_catalog_order\([^)]*\) from public, anon, authenticated;/);
    const sent = read("src/lib/catalog/actions.ts").split('rpc("public_catalog_order", {')[1].split("});")[0];
    assert.ok(!/price|total|fee/.test(sent), "o app não manda valores para o banco");
    assert.ok(read("src/components/app/notification-button.tsx").includes('"/sounds/pedido.wav"'));
    assert.ok(existsSync("public/sounds/pedido.wav"));
    assert.ok(existsSync("supabase/rollback/20261214000000_public_catalog.down.sql"));
  });
});
