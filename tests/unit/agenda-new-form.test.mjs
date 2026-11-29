import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { pickedStarts, repeatStarts } from "../../src/lib/agenda/repeat.ts";
import { blocksOfDay, localDateTime, slotMinutes, weekAfter } from "../../src/lib/agenda/slots.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("datas escolhidas saem em ordem, com o horário principal junto", () => {
  assert.deepEqual(pickedStarts("2026-12-10T09:00", ["2026-12-03T15:30", "", "2026-12-10T14:00"]), ["2026-12-03T15:30", "2026-12-10T09:00", "2026-12-10T14:00"]);
});

test("datas escolhidas: recusa uma só, mais de 12, repetida ou ilegível", () => {
  const day = (n) => `2026-12-${String(n).padStart(2, "0")}T09:00`;
  const eleven = Array.from({ length: 11 }, (_, i) => day(i + 2));
  assert.equal(pickedStarts(day(1), eleven).length, 12);
  assert.equal(pickedStarts(day(1), [...eleven, day(13)]), null);
  assert.equal(pickedStarts(day(1), []), null);
  assert.equal(pickedStarts(day(1), [""]), null);
  assert.equal(pickedStarts(day(1), [day(1)]), null);
  assert.equal(pickedStarts(day(1), [`${day(1)}:00`]), null);
  assert.equal(pickedStarts(day(1), ["amanhã"]), null);
});

test("a próxima data sugerida é uma semana depois, virando mês e ano", () => {
  assert.equal(weekAfter("2026-12-28T18:15"), "2027-01-04T18:15");
  assert.equal(weekAfter("2028-02-25T08:00"), "2028-03-03T08:00");
  assert.equal(weekAfter(""), "");
});

test("sem repetição vai só o horário informado", () => {
  assert.deepEqual(repeatStarts("2026-12-01T14:30", "", 0), ["2026-12-01T14:30"]);
});

test("semanal, quinzenal e mensal contam o primeiro e mantêm o horário", () => {
  assert.deepEqual(repeatStarts("2026-12-22T09:00", "weekly", 3), ["2026-12-22T09:00", "2026-12-29T09:00", "2027-01-05T09:00"]);
  assert.deepEqual(repeatStarts("2026-12-01T09:00", "biweekly", 3), ["2026-12-01T09:00", "2026-12-15T09:00", "2026-12-29T09:00"]);
  assert.deepEqual(repeatStarts("2026-11-10T18:15", "monthly", 3), ["2026-11-10T18:15", "2026-12-10T18:15", "2027-01-10T18:15"]);
});

test("pedido de repetição inválido é recusado", () => {
  for (const [start, repeat, times] of [
    ["2026-12-01T09:00", "weekly", 1],
    ["2026-12-01T09:00", "weekly", 13],
    ["2026-12-01T09:00", "weekly", 2.5],
    ["2026-12-01T09:00", "weekly", Number.NaN],
    ["2026-12-01T09:00", "daily", 3],
    ["2026-12-01T09:00", "__proto__", 3],
    ["ontem", "weekly", 3],
  ]) {
    assert.equal(repeatStarts(start, repeat, times), null, `${repeat} ${times} ${start}`);
  }
});

test("toque na grade vira meia hora cheia, sem sair do dia", () => {
  assert.equal(slotMinutes(0, 64, 8), 480);
  assert.equal(slotMinutes(95, 64, 8), 540); // 1h29 abaixo do topo → 09:00
  assert.equal(slotMinutes(97, 64, 8), 570);
  assert.equal(slotMinutes(-30, 64, 0), 0);
  assert.equal(slotMinutes(100000, 64, 0), 1410);
  assert.equal(localDateTime("2026-12-01", 570), "2026-12-01T09:30");
  assert.equal(localDateTime("2026-12-01", 1440), "2026-12-01T23:59");
});

test("bloqueio é recortado em cada dia, no horário de São Paulo", () => {
  const block = { id: "b", professional_id: "p", professional_name: "Ana", reason: null, starts_at: "2026-12-01T15:00:00Z", ends_at: "2026-12-03T13:00:00Z" };
  const span = (day) => blocksOfDay([block], day).map((row) => [row.startMin, row.endMin]);
  assert.deepEqual(span("2026-11-30"), []);
  assert.deepEqual(span("2026-12-01"), [[720, 1440]]);
  assert.deepEqual(span("2026-12-02"), [[0, 1440]]);
  assert.deepEqual(span("2026-12-03"), [[0, 600]]);
  // termina exatamente à meia-noite: não sobra faixa no dia seguinte
  assert.deepEqual(blocksOfDay([{ ...block, ends_at: "2026-12-02T03:00:00Z" }], "2026-12-02"), []);
});

test("o formulário não impõe preço e duração: campos visíveis, vazios por padrão", () => {
  const form = read("src/components/app/agenda-appointment-form.tsx");
  assert.doesNotMatch(form, /type="hidden" name="(price|durationMinutes)"/);
  assert.match(form, /const \[duration, setDuration\] = useState\(""\)/);
  assert.match(form, /const \[price, setPrice\] = useState\(""\)/);
  assert.match(form, /link\?\.price_override \?\? service\?\.sale_price/);
});

test("a ação recusa valor ilegível e cria cada repetição pelo mesmo caminho das conferências", () => {
  const actions = read("src/lib/agenda/actions.ts");
  assert.match(actions, /Preço inválido\./);
  assert.match(actions, /Duração inválida/);
  assert.match(actions, /for \(const startsAtLocal of starts\) \{\s*const result = await createAppointmentCore/);
});

test("busca de cliente filtra pela empresa e não manda a lista inteira ao navegador", () => {
  const actions = read("src/lib/agenda/actions.ts");
  assert.match(actions, /\.eq\("company_id", current\.company\.id\)[\s\S]*?\.limit\(8\)/);
  assert.doesNotMatch(read("src/app/(app)/app/agenda/page.tsx"), /listAgendaCustomers/);
});
