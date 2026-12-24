import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseCart } from "../../src/lib/catalog/order.ts";
import { discountPercent, livePrice, parsePromo, priceChangedMessage, promoEndsLabel, promoOn, promoState, toLocalInput } from "../../src/lib/catalog/promo.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
// 2026-12-24 12:00 em Brasília
const NOW = Date.parse("2026-12-24T12:00:00-03:00");
const ok = (result) => {
  assert.ok("value" in result, JSON.stringify(result));
  return result.value;
};

describe("Promoção: cadastro (parsePromo)", () => {
  it("tudo vazio = sem promoção", () => {
    assert.deepEqual(ok(parsePromo({ price: "", from: "", until: "" }, 30, NOW)), { promo_price: null, promo_starts_at: null, promo_ends_at: null });
  });

  it("só o preço: vale até tirar (sem datas)", () => {
    assert.deepEqual(ok(parsePromo({ price: "19,9", from: "", until: "" }, 30, NOW)), { promo_price: 19.9, promo_starts_at: null, promo_ends_at: null });
  });

  it("as datas são do horário de Brasília e vão em UTC", () => {
    const value = ok(parsePromo({ price: "20", from: "2026-12-25T08:00", until: "2026-12-31T23:59" }, 30, NOW));
    assert.equal(value.promo_starts_at, "2026-12-25T11:00:00.000Z");
    assert.equal(value.promo_ends_at, "2027-01-01T02:59:00.000Z");
  });

  it("só o fim também vale", () => {
    assert.equal(ok(parsePromo({ price: "20", from: "", until: "2026-12-31T23:59" }, 30, NOW)).promo_starts_at, null);
  });

  it("recusa preço igual, maior, zero ou ilegível, com a mensagem certa", () => {
    assert.match(parsePromo({ price: "30", from: "", until: "" }, 30, NOW).error, /menor que o preço de venda \(R\$\s30,00\)/);
    assert.match(parsePromo({ price: "35", from: "", until: "" }, 30, NOW).error, /menor que o preço de venda/);
    assert.match(parsePromo({ price: "0", from: "", until: "" }, 30, NOW).error, /maior que zero/);
    assert.match(parsePromo({ price: "abc", from: "", until: "" }, 30, NOW).error, /maior que zero/);
    assert.match(parsePromo({ price: "-3", from: "", until: "" }, 30, NOW).error, /maior que zero/);
  });

  it("datas sem preço: pede o preço ou que apague as datas", () => {
    assert.match(parsePromo({ price: "", from: "2026-12-25T08:00", until: "" }, 30, NOW).error, /preço promocional ou apague as datas/);
  });

  it("data que não existe ou formato errado: recusa (31/02 não vira 3 de março)", () => {
    assert.match(parsePromo({ price: "20", from: "", until: "2027-02-31T10:00" }, 30, NOW).error, /data e a hora/);
    assert.match(parsePromo({ price: "20", from: "25/12/2026 08:00", until: "" }, 30, NOW).error, /data e a hora/);
  });

  it("o fim tem de estar no futuro e depois do início", () => {
    assert.match(parsePromo({ price: "20", from: "", until: "2026-12-24T11:59" }, 30, NOW).error, /no futuro/);
    assert.match(parsePromo({ price: "20", from: "", until: "2026-12-24T12:00" }, 30, NOW).error, /no futuro/);
    assert.match(parsePromo({ price: "20", from: "2026-12-26T10:00", until: "2026-12-26T10:00" }, 30, NOW).error, /depois do início/);
    assert.match(parsePromo({ price: "20", from: "2026-12-27T10:00", until: "2026-12-26T10:00" }, 30, NOW).error, /depois do início/);
  });

  it("promoção já encerrada não trava outra edição: o fim que não mudou passa", () => {
    const ended = "2026-12-20T23:59:00.000Z";
    const until = toLocalInput(ended);
    assert.ok(parsePromo({ price: "20", from: "", until }, 30, NOW, ended).value);
    // mudar o fim para outra data passada volta a ser recusado
    assert.match(parsePromo({ price: "20", from: "", until: "2026-12-21T10:00" }, 30, NOW, ended).error, /no futuro/);
  });

  it("toLocalInput volta o que foi gravado e aceita vazio", () => {
    assert.equal(toLocalInput("2027-01-01T02:59:00.000Z"), "2026-12-31T23:59");
    assert.equal(toLocalInput(null), "");
    assert.equal(toLocalInput("lixo"), "");
  });
});

describe("Promoção: situação e preço de agora", () => {
  const base = { sale_price: 30, promo_price: 20, promo_starts_at: null, promo_ends_at: null };

  it("sem preço promocional, ou promoção que não é menor: nenhuma", () => {
    assert.equal(promoState({ ...base, promo_price: null }, NOW), "none");
    assert.equal(promoState({ ...base, promo_price: 30 }, NOW), "none");
    assert.equal(promoState({ ...base, promo_price: 0 }, NOW), "none");
  });

  it("programada, valendo e encerrada, com os limites exatos (início inclusive, fim exclusivo)", () => {
    const starts = "2026-12-24T15:00:00.000Z";
    const ends = "2026-12-25T15:00:00.000Z";
    const p = { ...base, promo_starts_at: starts, promo_ends_at: ends };
    assert.equal(promoState(p, Date.parse(starts) - 1), "scheduled");
    assert.equal(promoState(p, Date.parse(starts)), "active");
    assert.equal(promoState(p, Date.parse(ends) - 1), "active");
    assert.equal(promoState(p, Date.parse(ends)), "ended");
    assert.equal(promoState(base, NOW), "active");
  });

  it("a página troca o preço sozinha quando a promoção acaba", () => {
    const shop = { price: 20, list_price: 30, promo_ends_ms: NOW + 60_000 };
    assert.equal(promoOn(shop, NOW), true);
    assert.equal(livePrice(shop, NOW), 20);
    assert.equal(promoOn(shop, NOW + 59_999), true);
    assert.equal(promoOn(shop, NOW + 60_000), false);
    assert.equal(livePrice(shop, NOW + 60_000), 30);
  });

  it("sem fim a promoção não acaba na página; sem promoção, o preço é o normal", () => {
    assert.equal(livePrice({ price: 20, list_price: 30, promo_ends_ms: null }, NOW + 10 ** 12), 20);
    assert.equal(livePrice({ price: 30, list_price: null, promo_ends_ms: null }, NOW), 30);
    assert.equal(promoOn({ price: 30, list_price: null, promo_ends_ms: null }, NOW), false);
  });

  it("selo de desconto e fim em Brasília", () => {
    assert.equal(discountPercent(30, 20), 33);
    assert.equal(discountPercent(28, 22), 21);
    assert.equal(discountPercent(100, 99.9), 1);
    assert.equal(promoEndsLabel(Date.parse("2027-01-01T02:59:00.000Z")), "31/12 às 23:59");
  });
});

describe("Promoção: aviso quando o preço subiu", () => {
  it("promoção que acabou: singular, plural e a frase de despedida", () => {
    assert.equal(
      priceChangedMessage(["Açaí 500ml"], []),
      "A promoção de Açaí 500ml acabou enquanto você escolhia. Já atualizamos o carrinho. Confira e, se quiser, finalize de novo. Fique de olho: sempre tem novidade!"
    );
    assert.match(priceChangedMessage(["A", "B"], []), /^As promoções de A e B acabaram enquanto você escolhia\./);
    assert.match(priceChangedMessage(["A", "B", "C"], []), /de A, B e C acabaram/);
    assert.match(priceChangedMessage(["A", "B", "C", "D", "E"], []), /de A, B, C e mais 2 acabaram/);
  });

  it("preço que mudou sem promoção, os dois juntos e o caso sem nomes", () => {
    assert.match(priceChangedMessage([], ["Pizza"]), /^O preço de Pizza mudou enquanto você escolhia\. Já atualizamos o carrinho/);
    assert.match(priceChangedMessage(["Açaí"], ["Pizza"]), /^A promoção de Açaí acabou e o preço de Pizza mudou/);
    assert.match(priceChangedMessage([], []), /^Os preços mudaram/);
  });
});

describe("Promoção: o carrinho manda o preço que o cliente viu", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const cart = (extra) => JSON.stringify([{ product_id: id, quantity: 1, ...extra }]);

  it("aceita o preço, arredonda em centavos e não manda quando não veio", () => {
    assert.equal(parseCart(cart({ price: 22 }))[0].price, 22);
    assert.equal(parseCart(cart({ price: 22.1 + 0.2 }))[0].price, 22.3);
    assert.equal("price" in parseCart(cart({}))[0], false);
  });

  it("recusa preço que não é número, negativo ou absurdo", () => {
    for (const price of ["22", null, -1, 1e9, Number.NaN]) assert.equal(parseCart(cart({ price })), null, String(price));
  });
});

describe("Promoção: ligações do código", () => {
  const store = read("src/components/catalog/catalog-store.tsx");
  const action = read("src/lib/catalog/actions.ts");
  const form = read("src/components/app/product-form.tsx");
  const productActions = read("src/lib/products/actions.ts");
  const sql = read("supabase/migrations/20261231010000_catalog_promo.sql");
  const down = read("supabase/rollback/20261231010000_catalog_promo.down.sql");

  it("a loja cobra no carrinho o preço de agora, manda o preço visto e se atualiza quando o servidor recusa", () => {
    assert.match(store, /livePrice\(product, clock\)/);
    assert.match(store, /price: line\.unit/);
    assert.match(store, /if \(state\.refresh\) router\.refresh\(\)/);
    assert.match(store, /setInterval\(\(\) => setClock\(openedAt \+ \(Date\.now\(\) - loadedAt\)\), 5000\)/);
    assert.match(store, /PROMO_SECTION/);
    assert.match(store, /acabou|acabaram/);
  });

  it("a recusa do banco vira o aviso e pede para atualizar", () => {
    assert.match(action, /result\.code === "price_changed"/);
    assert.match(action, /priceChangedMessage\(result\.promo_ended \?\? \[\], result\.changed \?\? \[\]\)/);
    assert.match(action, /refresh: true/);
  });

  it("o bloco de promoção só aparece em produto já cadastrado, para quem altera preço, e nunca em adicional", () => {
    assert.match(form, /const showPromo = isEditing && canEditPrice && addonRole !== "addon"/);
    for (const name of ["promoPrice", "promoFrom", "promoUntil"]) assert.match(form, new RegExp(`name="${name}"`));
  });

  it("o servidor só grava a promoção de quem altera preço e só quando o bloco veio no formulário", () => {
    assert.match(productActions, /can\(current\.role, "pricing\.edit"\) && formData\.has\("promoPrice"\)/);
    assert.match(productActions, /\.\.\.promo,/);
    assert.match(productActions, /products_promo/);
  });

  it("nada de HTML solto na loja", () => {
    assert.equal(store.includes("dangerouslySetInnerHTML"), false);
  });

  it("migration: preço de agora no banco, recusa de tela velha, liberação das colunas e trava própria (a função de preço dos serviços fica intacta)", () => {
    const code = sql.replace(/--[^\n]*/g, "");
    assert.match(code, /create or replace function public\.catalog_effective_price/);
    assert.match(code, /'price_changed'/);
    assert.match(code, /grant update \(promo_price, promo_starts_at, promo_ends_at\) on public\.products to authenticated/);
    assert.match(code, /create trigger products_guard_promo before insert or update of promo_price, promo_starts_at, promo_ends_at/);
    // a guard_price_cost_change também serve aos serviços: não pode ser reescrita aqui
    assert.equal(/function public\.guard_price_cost_change/i.test(code), false);
    assert.equal(/cost_price/.test(code.match(/CREATE OR REPLACE FUNCTION public\.public_catalog_info[\s\S]*?\$function\$;/)?.[0] ?? ""), false);
  });

  it("volta: devolve vitrine e pedido, tira a trava, a função e as colunas", () => {
    const code = down.replace(/--[^\n]*/g, "");
    assert.match(code, /CREATE OR REPLACE FUNCTION public\.public_catalog_order/);
    assert.match(code, /CREATE OR REPLACE FUNCTION public\.public_catalog_info/);
    assert.match(code, /drop trigger products_guard_promo/);
    assert.match(code, /drop function public\.catalog_effective_price/);
    assert.match(code, /drop column promo_price/);
    assert.equal(/price_changed|catalog_effective_price\(p\./.test(code.replace(/drop function public\.catalog_effective_price[^;]*;/, "")), false);
  });
});
