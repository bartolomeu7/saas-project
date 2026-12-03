import test from "node:test";
import assert from "node:assert/strict";
import { describeRepeated, findRepeated } from "../../src/lib/agenda/repeated.ts";
import { agendaPeriodMessage, outOfAgendaPeriod } from "../../src/lib/agenda/period.ts";

const at = (hm) => Date.parse(`2026-12-03T${hm}:00-03:00`);
const row = (over) => ({ starts_at: "2026-12-03T12:00:00Z", ends_at: "2026-12-03T13:00:00Z", status: "completed", service_id: "corte", professional_id: null, customer_id: null, ...over });
const slot = [{ start: at("09:30"), end: at("10:00") }]; // 12:30Z, dentro do 09:00–10:00 já lançado

const why = (who, over, slots = slot) => findRepeated(slots, { serviceId: "corte", ...who }, [row(over)]).map((r) => r.why);

test("mesmo profissional: concluído e falta avisam; aberto fica com a recusa do banco", () => {
  const who = { professionalId: "p1", customerId: "c1" };
  assert.deepEqual(why(who, { professional_id: "p1" }), ["mesmo profissional"]);
  assert.deepEqual(why(who, { professional_id: "p1", status: "no_show" }), ["mesmo profissional"]);
  assert.deepEqual(why(who, { professional_id: "p1", status: "scheduled", customer_id: "c1" }), []);
  assert.deepEqual(why(who, { professional_id: "p1", status: "cancelled" }), []);
});

test("mesmo cliente avisa com qualquer profissional", () => {
  assert.deepEqual(why({ customerId: "c1" }, { customer_id: "c1", status: "scheduled", service_id: "barba" }), ["mesmo cliente"]);
  assert.deepEqual(why({ professionalId: "p1", customerId: "c1" }, { customer_id: "c1", professional_id: "p2" }), ["mesmo cliente"]);
  assert.deepEqual(why({ customerId: "c1" }, { customer_id: "c2" }), []);
});

test("mesmo serviço só vale sem cliente e sem profissional", () => {
  assert.deepEqual(why({}, {}), ["mesmo serviço"]);
  assert.deepEqual(why({}, { service_id: "barba" }), []);
  assert.deepEqual(why({ professionalId: "p1" }, {}), []);
  assert.deepEqual(why({ customerId: "c1" }, {}), []);
});

test("só horário que se cruza; encostado não conta; vale para qualquer um dos horários novos", () => {
  assert.deepEqual(why({}, {}, [{ start: at("10:00"), end: at("10:30") }]), []);
  assert.deepEqual(why({}, {}, [{ start: at("08:30"), end: at("09:00") }]), []);
  assert.deepEqual(why({}, {}, [{ start: at("15:00"), end: at("15:30") }, { start: at("09:00"), end: at("09:30") }]), ["mesmo serviço"]);
});

test("aviso em português, no horário de São Paulo, com no máximo três linhas", () => {
  const found = findRepeated(slot, { serviceId: "corte" }, Array.from({ length: 5 }, () => row({ services: { name: "Corte" } })));
  const text = describeRepeated(found);
  assert.match(text, /^Já existe atendimento neste horário: 03\/12 09:00 · Corte · concluído, mesmo serviço;/);
  assert.match(text, /; e mais 2\.$/);
  assert.equal(text.split("Corte").length - 1, 3);
});

test("limite: a mensagem mostra as datas reais", () => {
  assert.equal(outOfAgendaPeriod(2024, 2026), false);
  assert.equal(outOfAgendaPeriod(2029, 2026), false);
  assert.equal(outOfAgendaPeriod(2023, 2026), true);
  assert.equal(outOfAgendaPeriod(2030, 2026), true);
  assert.equal(outOfAgendaPeriod(NaN, 2026), true);
  assert.equal(agendaPeriodMessage(2026), "Data fora do período permitido: de 01/01/2024 até 31/12/2029.");
});
