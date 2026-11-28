import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { chargeLink, chargeMessage, filterDebts, groupByCustomer } from "../../src/lib/finance/collections.ts";
import { birthdayLink, upcomingBirthdays } from "../../src/lib/customers/birthdays.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const brl = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const sale = (id, customer, soldAt, outstanding, extra = {}) => ({
  sale_id: id,
  customer_id: customer?.id ?? null,
  customer_name: customer?.name ?? null,
  customer_phone: customer?.phone ?? null,
  customer_whatsapp: customer?.zap ?? null,
  items: "Lavagem",
  sold_at: soldAt,
  due_date: null,
  total_amount: outstanding,
  paid_amount: 0,
  outstanding_amount: outstanding,
  payment_status: "pending",
  ...extra,
});
const jose = { id: "c1", name: "José da Silva", phone: "(11) 3333-4444", zap: "5511999990000" };
const ana = { id: "c2", name: "Ana & Cia", phone: null, zap: null };
const rows = [
  sale("a", ana, "2026-11-20T12:00:00Z", 10),
  sale("b", jose, "2026-11-25T12:00:00Z", 0.2),
  sale("c", null, "2026-01-01T12:00:00Z", 5),
  sale("d", jose, "2026-11-10T12:00:00Z", 0.1),
];

test("agrupa por cliente, soma sem erro de centavos e ordena por quem deve há mais tempo (sem cliente no fim)", () => {
  const debts = groupByCustomer(rows);
  assert.deepEqual(debts.map((d) => d.name), ["José da Silva", "Ana & Cia", "Venda sem cliente"]);
  assert.equal(debts[0].total, 0.3);
  assert.equal(debts[0].since, "2026-11-10T12:00:00Z");
  assert.deepEqual(debts[0].sales.map((s) => s.sale_id), ["d", "b"]);
});

test("busca por nome sem acento ou por dígitos do telefone/WhatsApp", () => {
  const debts = groupByCustomer(rows);
  const names = (q) => filterDebts(debts, q).map((d) => d.name);
  assert.deepEqual(names("jose"), ["José da Silva"]);
  assert.deepEqual(names("  ANA "), ["Ana & Cia"]);
  assert.deepEqual(names("3333-4444"), ["José da Silva"]);
  assert.deepEqual(names("99999"), ["José da Silva"]);
  assert.deepEqual(names("99"), []);
  assert.deepEqual(names("ninguém"), []);
  assert.equal(names("").length, 3);
});

test("mensagem de cobrança lista as vendas e o total; o link codifica tudo", () => {
  const debt = groupByCustomer(rows)[0];
  const message = chargeMessage(debt, "Lava & Brilha #1");
  assert.equal(
    message,
    ["Olá, José! Aqui é Lava & Brilha #1.", "Em aberto no seu nome:", `• 10/11/2026 (Lavagem): ${brl(0.1)}`, `• 25/11/2026 (Lavagem): ${brl(0.2)}`, `Total: ${brl(0.3)}`, "Pode me avisar quando conseguir acertar? Obrigado!"].join("\n")
  );
  const link = new URL(chargeLink(debt, "Lava & Brilha #1"));
  assert.equal(link.origin + link.pathname, "https://wa.me/5511999990000");
  assert.equal(link.searchParams.get("text"), message);
});

test("mais de 10 vendas: a mensagem resume o resto; sem cliente ou sem número não há link", () => {
  const many = Array.from({ length: 13 }, (_, i) => sale(`s${i}`, jose, `2026-11-${String(i + 1).padStart(2, "0")}T12:00:00Z`, 1));
  const message = chargeMessage(groupByCustomer(many)[0], "X");
  assert.equal(message.split("\n").filter((line) => line.startsWith("• ")).length, 11);
  assert.match(message, /• e mais 3 vendas/);
  const [, semZap, semCliente] = groupByCustomer(rows);
  assert.equal(chargeLink(semZap, "X"), null);
  assert.equal(chargeLink({ ...semCliente, whatsapp: "5511999990000" }, "X"), null);
});

test("aniversariantes: hoje, virada de ano, 29/02 e janela de 30 dias", () => {
  const people = [
    { name: "hoje", birth_date: "1990-12-20" },
    { name: "ano que vem", birth_date: "1985-01-05" },
    { name: "fora", birth_date: "1985-01-25" },
    { name: "ontem", birth_date: "1985-12-19" },
    { name: "sem data", birth_date: "" },
  ];
  const result = upcomingBirthdays(people, "2026-12-20");
  assert.deepEqual(result.map((r) => [r.name, r.daysUntil, r.day, r.turning]), [["hoje", 0, "20/12", 36], ["ano que vem", 16, "05/01", 42]]);
  const leap = [{ birth_date: "2000-02-29" }];
  assert.deepEqual(upcomingBirthdays(leap, "2027-02-27").map((r) => [r.daysUntil, r.day]), [[1, "28/02"]]);
  assert.deepEqual(upcomingBirthdays(leap, "2028-02-28").map((r) => [r.daysUntil, r.day]), [[1, "29/02"]]);
  assert.equal(birthdayLink(null, "Ana", "X"), null);
  assert.match(birthdayLink("5511999990000", "Ana Souza", "X & Y"), /^https:\/\/wa\.me\/5511999990000\?text=Ol%C3%A1%2C%20Ana!/);
});

test("as telas novas respeitam a permissão do financeiro e abrem o WhatsApp em aba isolada", () => {
  assert.match(read("src/app/(app)/app/financeiro/extrato/[customerId]/page.tsx"), /if \(!can\(current\.role, "finance\.view"\)\) return <NoAccess/);
  for (const file of ["src/components/app/customer-debts.tsx", "src/app/(app)/app/clientes/aniversariantes/page.tsx"]) {
    assert.match(read(file), /rel="noopener noreferrer"/, file);
  }
});

test("repetição parcial deixa a janela do agendamento aberta", () => {
  assert.match(read("src/lib/agenda/actions.ts"), /code: "partial"/);
  assert.match(read("src/components/app/agenda-appointment-form.tsx"), /if \(state\.code !== "partial"\) onSuccess\?\.\(\);/);
});
