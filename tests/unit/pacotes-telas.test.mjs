import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { describeBalance, listPrice, packageState, parsePackageItems } from "../../src/lib/packages/parse.ts";
import { hasPackageItems, isPackageOnly, itemTotals, parseItemRows, rowsFromAppointment } from "../../src/lib/agenda/items.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CREDIT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

test("serviços do pacote: linhas válidas, linha em branco ignorada", () => {
  const rows = JSON.stringify([{ service_id: A, sessions: "4" }, { service_id: "", sessions: "1" }, { service_id: B, sessions: 2 }]);
  assert.deepEqual(parsePackageItems(rows), { items: [{ service_id: A, sessions: 4 }, { service_id: B, sessions: 2 }] });
});

test("serviços do pacote: recusa o que o banco recusaria", () => {
  const bad = (rows) => assert.ok("error" in parsePackageItems(typeof rows === "string" ? rows : JSON.stringify(rows)), JSON.stringify(rows));
  bad([]);
  bad("não é json");
  bad({ service_id: A, sessions: 1 });
  bad([{ service_id: "x", sessions: "1" }]);
  bad([{ service_id: A, sessions: "0" }]);
  bad([{ service_id: A, sessions: "100" }]);
  bad([{ service_id: A, sessions: "a" }]);
  bad([{ service_id: A, sessions: "1.5" }]);
  bad([{ service_id: A, sessions: "1" }, { service_id: A, sessions: "2" }]);
  bad(Array.from({ length: 21 }, (_, i) => ({ service_id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`, sessions: "1" })));
});

test("preço de tabela das sessões avulsas, com centavos certos", () => {
  assert.equal(listPrice([{ sessions: 4, sale_price: 50 }, { sessions: 2, sale_price: 100.1 }]), 400.2);
  assert.equal(listPrice([{ sessions: 3, sale_price: 0.1 }]), 0.3);
  assert.equal(listPrice([]), 0);
});

test("estado do pacote para mostrar", () => {
  const today = "2026-12-10";
  assert.equal(packageState({ status: "active", expires_on: null }, today), "active");
  assert.equal(packageState({ status: "active", expires_on: "2026-12-10" }, today), "active");
  assert.equal(packageState({ status: "active", expires_on: "2026-12-09" }, today), "expired");
  assert.equal(packageState({ status: "closed", expires_on: "2027-01-01" }, today), "closed");
  assert.equal(packageState({ status: "cancelled", expires_on: null }, today), "cancelled");
});

test("saldo em texto, no singular e no plural", () => {
  assert.equal(describeBalance({ sessions: 4, used: 1, reserved: 0, remaining: 3 }), "3 restantes de 4 (1 usada, 0 agendadas)");
  assert.equal(describeBalance({ sessions: 2, used: 0, reserved: 1, remaining: 1 }), "1 restante de 2 (0 usadas, 1 agendada)");
});

test("sessão de pacote atravessa a lista de itens do atendimento", () => {
  const rows = JSON.stringify([{ key: `service:${A}`, quantity: "1", price: "", credit: CREDIT }, { key: `service:${B}`, quantity: "2", price: "10,50" }]);
  assert.deepEqual(parseItemRows(rows), {
    items: [
      { type: "service", id: A, quantity: "1", package_credit_id: CREDIT },
      { type: "service", id: B, quantity: "2", unit_price: "10.50" },
    ],
  });
});

test("sessão de pacote: só serviço, quantidade 1 e saldo válido", () => {
  const bad = (row) => assert.ok("error" in parseItemRows(JSON.stringify([row])), JSON.stringify(row));
  bad({ key: `product:${A}`, quantity: "1", price: "", credit: CREDIT });
  bad({ key: `service:${A}`, quantity: "2", price: "", credit: CREDIT });
  bad({ key: `service:${A}`, quantity: "1", price: "", credit: "nao-uuid" });
});

test("a prévia não cobra a sessão do pacote, mas conta o tempo", () => {
  const catalog = { services: [{ id: A, name: "S", duration_minutes: 30, sale_price: 50 }], products: [], links: [] };
  assert.deepEqual(itemTotals([{ key: `service:${A}`, quantity: "1", price: "", credit: CREDIT }], "", catalog), { total: 0, minutes: 30, invalid: false });
  assert.deepEqual(itemTotals([{ key: `service:${A}`, quantity: "1", price: "" }], "", catalog), { total: 50, minutes: 30, invalid: false });
});

test("editar um atendimento mantém a sessão do pacote; só sessão = nada a cobrar", () => {
  const item = (extra) => ({ item_type: "service", service_id: A, product_id: null, description: "S", quantity: 1, unit_price: 0, duration_minutes: 30, position: 1, ...extra });
  const saved = [item({ package_credit_id: CREDIT })];
  assert.deepEqual(rowsFromAppointment({ service_id: A, price: 0, items: saved }), [{ key: `service:${A}`, quantity: "1", price: "0", credit: CREDIT }]);
  assert.equal(hasPackageItems(saved), true);
  assert.equal(isPackageOnly(saved), true);
  assert.equal(isPackageOnly([...saved, item({ position: 2, package_credit_id: null, unit_price: 10 })]), false);
  assert.equal(hasPackageItems([item({})]), false);
  assert.equal(isPackageOnly([]), false);
  assert.equal(isPackageOnly(undefined), false);
});

test("a ação do agendamento manda o saldo escolhido e a tela só o oferece com o cliente escolhido", () => {
  const actions = read("src/lib/agenda/actions.ts");
  assert.match(actions, /packageCreditId/);
  assert.match(actions, /package_credit_id: packageCreditId/);
  const form = read("src/components/app/agenda-appointment-form.tsx");
  assert.match(form, /listCustomerCreditsAction\(customerId\)/);
  assert.match(form, /name="packageCreditId"/);
});

test("ações dos pacotes conferem o identificador antes de chamar o banco", () => {
  const actions = read("src/lib/packages/actions.ts");
  for (const rpc of ["save_service_package", "sell_customer_package", "extend_customer_package", "close_customer_package", "charge_package_session", "reopen_package_session"]) {
    assert.match(actions, new RegExp(`rpc\\("${rpc}"`), rpc);
  }
  assert.match(actions, /listCustomerCreditsAction[\s\S]*?UUID\.test/);
});

test("a lista do dia e o painel usam o mesmo formulário para atendimento só com sessão de pacote", () => {
  for (const file of ["src/app/(app)/app/agenda/page.tsx", "src/components/app/agenda-week-calendar.tsx"]) {
    const source = read(file);
    assert.match(source, /isPackageOnly\(/, file);
    assert.match(source, /<CompletePackageForm /, file);
  }
});
