import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { storeStatus, WEEKDAYS, WEEK_ORDER } from "../../src/lib/catalog/hours.ts";
import { acceptedPayments, catalogError, PAYMENT_METHODS } from "../../src/lib/catalog/order.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261228000000_catalog_rules.sql");
const down = read("supabase/rollback/20261228000000_catalog_rules.down.sql");

describe("Regras do catálogo: texto do horário", () => {
  it("sem horário cadastrado não mostra nada e não bloqueia", () => {
    assert.equal(storeStatus({ configured: false }, false), null);
    assert.equal(storeStatus(undefined, false), null);
    assert.equal(storeStatus(null, true), null);
  });

  it("aberta: diz até que horas, nunca bloqueia", () => {
    assert.deepEqual(storeStatus({ configured: true, open: true, closes: "23:00" }, false), { open: true, blocked: false, label: "Aberto agora · fecha às 23:00" });
  });

  it("fechada: diz quando abre (hoje, amanhã, dia da semana, semana que vem)", () => {
    const label = (state) => storeStatus({ configured: true, open: false, ...state }, false).label;
    assert.equal(label({ opens: "18:00", days: 0, weekday: 3 }), "Fechado · abre hoje às 18:00");
    assert.equal(label({ opens: "18:00", days: 1, weekday: 4 }), "Fechado · abre amanhã às 18:00");
    assert.equal(label({ opens: "18:00", days: 2, weekday: 1 }), "Fechado · abre segunda às 18:00");
    assert.equal(label({ opens: "10:00", days: 7, weekday: 3 }), "Fechado · abre quarta que vem às 10:00");
    assert.equal(label({}), "Fechado", "sem próxima abertura");
  });

  it("fechada bloqueia, a não ser que a loja receba mesmo fechada", () => {
    const closed = { configured: true, open: false, opens: "18:00", days: 1, weekday: 4 };
    assert.equal(storeStatus(closed, false).blocked, true);
    assert.equal(storeStatus(closed, true).blocked, false);
    assert.equal(storeStatus(closed, true).open, false);
  });

  it("dias da semana: domingo = 0 como no banco, tela de segunda a domingo", () => {
    assert.equal(WEEKDAYS[0], "domingo");
    assert.equal(WEEKDAYS[3], "quarta");
    assert.deepEqual([...WEEK_ORDER].sort(), [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(WEEK_ORDER[0], 1);
    assert.equal(WEEK_ORDER[6], 0);
  });
});

describe("Regras do catálogo: pagamentos e mensagens", () => {
  it("só as formas aceitas, na ordem de sempre", () => {
    assert.deepEqual(acceptedPayments(["cartao_entrega", "pix"]).map((method) => method.id), ["pix", "cartao_entrega"]);
    assert.deepEqual(acceptedPayments(["boleto"]), []);
    assert.equal(acceptedPayments(PAYMENT_METHODS.map((method) => method.id)).length, 3);
  });

  it("as formas do código são as que o banco aceita (coluna, salvar e pedido)", () => {
    const ids = PAYMENT_METHODS.map((method) => method.id);
    const lists = [...sql.matchAll(/(?:array|not in) ?\(?\[?'pix'[^\])]*[\])]/g)].map((match) => [...match[0].matchAll(/'([a-z_]+)'/g)].map((id) => id[1]));
    assert.ok(lists.length >= 3, "default/check da coluna e validação do salvar");
    for (const list of lists) assert.deepEqual([...list].sort(), [...ids].sort());
  });

  it("os códigos novos de recusa têm texto para o cliente", () => {
    for (const code of ["outside_hours", "payment", "min_order"]) {
      assert.notEqual(catalogError(code), catalogError("qualquer-outro"), code);
      assert.match(catalogError(code), /\S{3}/);
    }
  });
});

describe("Regras do catálogo: migration", () => {
  it("colunas novas com padrão que não muda nenhuma loja existente", () => {
    assert.match(sql, /add column hours jsonb check \(hours is null or \(jsonb_typeof\(hours\) = 'array' and jsonb_array_length\(hours\) = 7\)\)/);
    assert.match(sql, /add column accept_when_closed boolean not null default false/);
    assert.match(sql, /add column min_order numeric\(12,2\) not null default 0 check \(min_order between 0 and 10000\)/);
    assert.match(sql, /add column payment_methods text\[\] not null default array\['pix', 'dinheiro', 'cartao_entrega'\]/);
  });

  it("o pedido confere horário, forma de pagamento e mínimo; a taxa de entrega fica fora do mínimo", () => {
    const order = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.public_catalog_order"));
    assert.match(order, /'code', 'outside_hours'/);
    assert.match(order, /'code', 'payment'/);
    assert.match(order, /v_subtotal < v_set\.min_order/);
    assert.match(order, /'min', v_set\.min_order/);
    assert.match(order, /now\(\) at time zone 'America\/Sao_Paulo'/);
    // o horário é conferido antes de qualquer dado do cliente
    assert.ok(order.indexOf("outside_hours") < order.indexOf("v_digits !~"));
    // o mínimo é conferido antes de gravar o pedido
    assert.ok(order.indexOf("min_order") < order.indexOf("insert into public.catalog_orders"));
    // o que o pedido já fazia continua
    for (const kept of ["pg_advisory_xact_lock", "rate_limit", "product_unavailable", "p_payment not in ('pix', 'dinheiro', 'cartao_entrega')"]) assert.ok(order.includes(kept), kept);
  });

  it("a vitrine devolve horário, estado de agora, mínimo e pagamentos", () => {
    for (const key of ["'hours'", "'hours_state'", "'accept_when_closed'", "'min_order'", "'payments'"]) assert.ok(sql.includes(key), key);
  });

  it("salvar ganha um 9º parâmetro com padrão e a função do horário fica fechada ao visitante", () => {
    assert.match(sql, /p_style text default null,\s+p_store jsonb default null/);
    assert.match(sql, /drop function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text\);/);
    assert.match(sql, /revoke all on function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text, jsonb\) from public, anon;/);
    assert.match(sql, /grant execute on function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text, jsonb\) to authenticated, service_role;/);
    assert.match(sql, /revoke all on function public\.catalog_hours_state\(jsonb, timestamp\) from public, anon, authenticated;/);
    assert.match(sql, /grant execute on function public\.catalog_hours_state\(jsonb, timestamp\) to service_role;/);
  });

  it("o rollback devolve as funções antigas, tira as colunas e não mexe em pedidos", () => {
    assert.match(down, /drop function public\.save_catalog_settings\(boolean, text, text, text, numeric, jsonb, text, text, jsonb\);/);
    assert.match(down, /create or replace function public\.save_catalog_settings\(/);
    assert.match(down, /drop function public\.catalog_hours_state\(jsonb, timestamp\);/);
    assert.match(down, /alter table public\.catalog_settings drop column hours, drop column accept_when_closed, drop column min_order, drop column payment_methods;/);
    assert.doesNotMatch(down, /outside_hours|min_order'|p_store/, "as funções de volta não têm as regras novas");
    assert.doesNotMatch(down, /drop table|truncate|delete from public\.catalog_orders/i);
    assert.match(down, /'code', 'closed'/, "devolve o pedido antigo");
  });
});

describe("Regras do catálogo: ligação no app", () => {
  it("a ação lê os campos novos e manda tudo no p_store", () => {
    const action = read("src/lib/catalog/staff-actions.ts");
    for (const field of ['formData.get("minOrder")', 'formData.get("hours")', 'formData.get("acceptClosed")', 'formData.getAll("payment")']) assert.ok(action.includes(field), field);
    assert.match(action, /p_store: \{ hours, accept_when_closed:[^}]*min_order: minOrder\.toFixed\(2\), payment_methods: payments \}/);
  });

  it("o formulário tem horário, receber fechada, mínimo e pagamentos com os nomes que a ação lê", () => {
    const form = read("src/components/catalog/catalog-settings-form.tsx");
    for (const field of ['name="hours"', 'name="acceptClosed"', 'name="minOrder"', 'name="payment"']) assert.ok(form.includes(field), field);
    assert.match(form, /WEEK_ORDER\.map/);
  });

  it("a loja bloqueia o envio fechada ou abaixo do mínimo, e só oferece as formas aceitas", () => {
    const store = read("src/components/catalog/catalog-store.tsx");
    assert.match(store, /disabled=\{Boolean\(status\?\.blocked\) \|\| missing > 0\}/);
    assert.match(store, /acceptedPayments\(info\.payments\)/);
    assert.doesNotMatch(store, /PAYMENT_METHODS/);
    const page = read("src/app/(public)/loja/[slug]/page.tsx");
    assert.match(page, /storeStatus\(info\.hours_state, info\.accept_when_closed\)/);
    assert.match(page, /acceptedPayments\(info\.payments\)/);
  });

  it("os tipos do banco conhecem as colunas e o parâmetro novo", () => {
    const types = read("src/types/supabase.ts");
    assert.match(types, /p_store\?: Json \| null/);
    assert.equal([...types.matchAll(/accept_when_closed\??: boolean/g)].length, 3, "Row, Insert e Update");
  });
});
