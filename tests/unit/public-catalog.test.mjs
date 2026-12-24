import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const { isCatalogSlug, suggestSlug, parseCart, orderMessage, whatsappLink, catalogError, CATALOG_ERRORS, catalogLayout, sectionOf, catalogBackground, CATALOG_BACKGROUNDS, ORDER_STATUS, isOrderStatus, notifyLink, hasNotify, validPhone } = await import("../../src/lib/catalog/order.ts");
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

  it("carrinho: id, quantidade inteira de 1 a 99 e, se vier, o preço visto (o resto é descartado)", () => {
    assert.deepEqual(parseCart('[{"product_id":"x","quantity":2,"price":0,"total":9,"unit_price":1}]'), [{ product_id: "x", quantity: 2, price: 0 }]);
    assert.deepEqual(parseCart('[{"product_id":"x","quantity":2,"total":9}]'), [{ product_id: "x", quantity: 2 }]);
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
    assert.ok(text.startsWith("🆕 Novo pedido #7\n🏪 Padaria Boa\n\n👤 Cliente: Maria\n"));
    for (const part of ["📞 Telefone: 11988887777", "📍 Endereço: Rua A, 10 - Centro (ap 2)", "🛒 Itens:\n• 2x Bolo - R$ 51,00", "🚚 Taxa de entrega: R$ 7,50\n💰 Total: R$ 58,50", "💳 Forma de pagamento: Cartão na entrega"]) {
      assert.ok(text.includes(part), part);
    }
    assert.ok(!plain(orderMessage({ ...order, delivery_type: "disabled", delivery_fee: 0 })).includes("Taxa de entrega"));
    assert.equal(whatsappLink("5511977776666", "a b&c"), "https://wa.me/5511977776666?text=a%20b%26c");
  });

  it("ramo: serviço troca os textos; lanchonete e açaí têm seções pela categoria do produto", () => {
    for (const niche of ["estetica", "lava_rapido", "estetica_automotiva"]) assert.deepEqual(catalogLayout(niche), { service: true, sections: ["Serviços", "Pacotes", "Adicionais"] }, niche);
    for (const niche of [null, "generico", "padaria"]) assert.deepEqual(catalogLayout(niche), { service: false, sections: [] });
    const { sections } = catalogLayout("lanchonete");
    assert.deepEqual(sections, ["Lanches", "Bebidas", "Porções", "Sobremesas", "Adicionais"]);
    for (const [category, section] of [["bebida", "Bebidas"], ["PORCOES", "Porções"], [" Porção ", "Porções"], ["adicional", "Adicionais"], ["Lanche", "Lanches"], ["Produtos", "Lanches"], [null, "Lanches"]]) {
      assert.equal(sectionOf(category, sections), section, String(category));
    }
    assert.equal(sectionOf("Açaí", catalogLayout("acai").sections), "Açaí");
  });

  it("etapas do pedido: uma depois da outra, de novo até concluído", () => {
    const path = ["novo"];
    while (ORDER_STATUS[path.at(-1)].next) path.push(ORDER_STATUS[path.at(-1)].next);
    assert.deepEqual(path, ["novo", "visto", "em_producao", "pronto", "saiu_entrega", "concluido"]);
    assert.deepEqual(path, Object.keys(ORDER_STATUS));
    for (const bad of ["cancelado", "toString", "", null]) assert.equal(isOrderStatus(bad), false, String(bad));
  });

  it("avisar cliente: texto por etapa, só de produção em diante, telefone conferido", () => {
    const text = (status) => decodeURIComponent(notifyLink(status, 7, "5511999998888").split("?text=")[1]);
    assert.ok(notifyLink("pronto", 7, "5511999998888").startsWith("https://wa.me/5511999998888?text="));
    assert.equal(text("em_producao"), "🍳 Seu pedido #7 entrou em produção! Já estamos preparando.");
    assert.equal(text("pronto"), "✅ Seu pedido #7 está pronto! Em breve sairá para entrega.");
    assert.equal(text("saiu_entrega"), "🛵 Seu pedido #7 saiu para entrega! Logo chega aí.");
    assert.equal(text("concluido"), "🎉 Seu pedido #7 foi concluído. Obrigado pela preferência!");
    for (const status of ["novo", "visto"]) assert.equal(hasNotify(status) || notifyLink(status, 7, "5511999998888") !== null, false, status);
    assert.equal(validPhone("5511999998888"), true);
    for (const bad of ["", "11999998888", "abc"]) assert.equal(validPhone(bad), false, bad);
  });

  it("cor de fundo: só as da lista; qualquer outra volta ao padrão", () => {
    assert.equal(catalogBackground("#ffffff").light, true);
    for (const bad of [null, "", "red", "#123456"]) assert.equal(catalogBackground(bad), CATALOG_BACKGROUNDS[0]);
    assert.equal(new Set(CATALOG_BACKGROUNDS.map((option) => option.hex)).size, CATALOG_BACKGROUNDS.length);
    for (const option of CATALOG_BACKGROUNDS.slice(1)) assert.match(option.hex, /^#[0-9a-f]{6}$/);
    assert.ok(existsSync("supabase/rollback/20261216000000_catalog_look.down.sql"));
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
