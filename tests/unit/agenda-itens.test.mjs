import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { itemDefaults, itemTotals, parseItemRows, rowsFromAppointment, serviceNames } from "../../src/lib/agenda/items.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const S1 = "acacacac-2000-0000-0000-000000000001";
const S2 = "acacacac-2000-0000-0000-000000000002";
const P1 = "acacacac-5000-0000-0000-000000000001";
const catalog = {
  services: [
    { id: S1, name: "S1", duration_minutes: 30, sale_price: 50 },
    { id: S2, name: "S2", duration_minutes: 60, sale_price: 100.1 },
  ],
  products: [{ id: P1, name: "P1", sale_price: 12.35 }],
  links: [{ professional_id: "pro", service_id: S1, duration_override_minutes: 45, price_override: 60 }],
};
const row = (key, quantity = "1", price = "") => ({ key, quantity, price });

test("padrões: do profissional para o serviço, senão do cadastro; produto não tem duração", () => {
  assert.deepEqual(itemDefaults(`service:${S1}`, "pro", catalog), { price: 60, minutes: 45 });
  assert.deepEqual(itemDefaults(`service:${S1}`, "", catalog), { price: 50, minutes: 30 });
  assert.deepEqual(itemDefaults(`product:${P1}`, "pro", catalog), { price: 12.35, minutes: 0 });
});

test("prévia bate com a regra do banco (mesmos números da bateria SQL)", () => {
  const rows = [row(`service:${S1}`), row(`service:${S2}`, "2"), row(`product:${P1}`, "3"), row("")];
  assert.deepEqual(itemTotals(rows, "pro", catalog), { total: 297.25, minutes: 165, invalid: false });
  // cada linha arredondada em centavos
  assert.deepEqual(itemTotals([row(`service:${S1}`, "1", "0,10"), row(`product:${P1}`, "0,333", "10")], "", catalog), { total: 3.43, minutes: 30, invalid: false });
  assert.deepEqual(itemTotals([row(`product:${P1}`, "abc")], "", catalog), { total: 0, minutes: 0, invalid: true });
});

test("o que foi digitado vira o formato do banco; linha sem item é ignorada", () => {
  const parsed = parseItemRows(JSON.stringify([row(`service:${S1}`, " 2 ", "1.280,5"), row(""), row(`product:${P1}`, "0,5"), row(`product:${P1}`, "", "0")]));
  assert.deepEqual(parsed.items, [
    { type: "service", id: S1, quantity: "2", unit_price: "1280.50" },
    { type: "product", id: P1, quantity: "0.5" },
    { type: "product", id: P1, quantity: "1", unit_price: "0.00" },
  ]);
  assert.deepEqual(parseItemRows("").items, []);
});

test("entradas ruins são recusadas com mensagem", () => {
  for (const raw of ["{", "{}", '"x"', JSON.stringify([row("service:1")]), JSON.stringify([row(`outro:${S1}`)])]) {
    assert.match(parseItemRows(raw).error, /Itens inválidos/, raw);
  }
  for (const quantity of ["0", "-1", "1,2345", "dois", "100000"]) {
    assert.match(parseItemRows(JSON.stringify([row(`service:${S1}`, quantity)])).error, /Quantidade/, quantity);
  }
  for (const price of ["abc", "-5", "1000000000"]) {
    assert.match(parseItemRows(JSON.stringify([row(`service:${S1}`, "1", price)])).error, /Preço/, price);
  }
  assert.match(parseItemRows(JSON.stringify(Array(21).fill(row(`service:${S1}`)))).error, /no máximo 20/);
});

test("editar: atendimento antigo vira uma linha com o preço dele; salvo volta na ordem", () => {
  assert.deepEqual(rowsFromAppointment({ service_id: S1, price: 57.5, items: [] }), [row(`service:${S1}`, "1", "57,5")]);
  const items = [
    { item_type: "product", service_id: null, product_id: P1, description: "P1", quantity: 0.5, unit_price: 10, duration_minutes: 0, position: 2 },
    { item_type: "service", service_id: S2, product_id: null, description: "S2", quantity: 2, unit_price: 100.1, duration_minutes: 120, position: 1 },
  ];
  assert.deepEqual(rowsFromAppointment({ service_id: S2, price: 1, items }), [row(`service:${S2}`, "2", "100,1"), row(`product:${P1}`, "0,5", "10")]);
  assert.equal(serviceNames(items, "reserva"), "2× S2");
  assert.equal(serviceNames([], "reserva"), "reserva");
});

test("um serviço só continua pelo caminho antigo; com itens vai pela função nova", () => {
  const core = read("src/lib/agenda/create-core.ts");
  assert.match(core, /input\.items\?\.length\s*\?\s*await supabase\.rpc\("create_appointment_with_items"/);
  assert.match(core, /:\s*await supabase\.rpc\("create_appointment", \{/);
  const form = read("src/components/app/agenda-appointment-form.tsx");
  assert.match(form, /value=\{extras\.length \? JSON\.stringify\(extras\) : ""\}/);
  assert.match(read("src/lib/agenda/actions.ts"), /rpc\("set_appointment_items"/);
  assert.match(read("src/components/app/agenda-week-calendar.tsx"), /\{open \? \([\s\S]*<AppointmentItemsEditor/);
});
