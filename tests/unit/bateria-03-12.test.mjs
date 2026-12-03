import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { decodeCsv, planImport, rowsFromCsv } from "../../src/lib/customers/import.ts";
import { repeatStarts } from "../../src/lib/agenda/repeat.ts";
import { hasStrayBraces, MESSAGE_KINDS } from "../../src/lib/messages/templates.ts";
import { itemTotals } from "../../src/lib/agenda/items.ts";
import { offeredTerms } from "../../src/lib/booking/validate.ts";

/** Falhas e melhorias achadas na bateria de 100 testes de 03/12/2026. */
const src = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const TODAY = "2026-12-03";

describe("planilha do Excel e telefones", () => {
  it("lê ANSI (Windows-1252) sem perder acentos e continua lendo UTF-8", () => {
    const text = "Nome;Telefone\r\nJoão Conceição;11988887777\r\n";
    for (const bytes of [Buffer.from(text, "latin1"), Buffer.from(text, "utf8")]) {
      assert.equal(rowsFromCsv(decodeCsv(bytes))[0].name, "João Conceição");
    }
  });

  it("o mesmo número com e sem DDD é repetido; DDDs diferentes não são", () => {
    const row = (phone) => ({ name: "Ana Teste", phone });
    assert.equal(planImport([row("988880001")], new Set(["11988880001"]), TODAY).duplicates.length, 1);
    assert.equal(planImport([row("11988880001")], new Set(["988880001"]), TODAY).duplicates.length, 1);
    assert.equal(planImport([row("11988880001"), row("988880001")], new Set(), TODAY).ready.length, 1);
    assert.equal(planImport([row("21988880001")], new Set(["11988880001"]), TODAY).ready.length, 1);
  });
});

describe("repetição mensal", () => {
  it("mês sem o dia usa o último dia, sem pular", () => {
    assert.deepEqual(
      repeatStarts("2027-01-31T10:00", "monthly", 4),
      ["2027-01-31T10:00", "2027-02-28T10:00", "2027-03-31T10:00", "2027-04-30T10:00"]
    );
    assert.deepEqual(repeatStarts("2027-05-10T09:00", "monthly", 2), ["2027-05-10T09:00", "2027-06-10T09:00"]);
  });
});

describe("chaves nas mensagens", () => {
  it("recusa espaço, chave dupla e chave sem par; aceita os marcadores certos", () => {
    for (const body of ["Oi { nome }", "Oi {{nome}}", "Oi {nome", "Oi nome}"]) assert.equal(hasStrayBraces(body), true, body);
    for (const kind of MESSAGE_KINDS) assert.equal(hasStrayBraces(kind.defaultBody), false, kind.kind);
  });
});

describe("prévia da comanda", () => {
  const catalog = { services: [{ id: "s", name: "S", duration_minutes: 30, sale_price: 50 }], products: [], links: [] };
  const row = (price, quantity = "1") => ({ key: "service:s", quantity, price });
  it("marca preço ou quantidade ilegível em vez de somar como zero", () => {
    assert.equal(itemTotals([row("abc")], "", catalog).invalid, true);
    assert.equal(itemTotals([row("", "0")], "", catalog).invalid, true);
    assert.deepEqual(itemTotals([row("30", "2")], "", catalog), { total: 60, minutes: 60, invalid: false });
  });
});

describe("preço e duração no link público", () => {
  const base = { price: 50, duration_minutes: 30 };
  const pro = (terms) => ({ service_ids: ["s"], terms: terms ? { s: terms } : undefined });
  it("usa o do profissional; com valores diferentes diz 'a partir de' o menor", () => {
    assert.deepEqual(offeredTerms("s", base, [pro({ price: 77, duration_minutes: 40 })]), { price: 77, duration_minutes: 40, variesPrice: false, variesDuration: false });
    assert.deepEqual(offeredTerms("s", base, [pro({ price: 77, duration_minutes: 40 }), pro()]), { price: 50, duration_minutes: 30, variesPrice: true, variesDuration: true });
    assert.deepEqual(offeredTerms("s", base, []), { ...base, variesPrice: false, variesDuration: false });
  });
  it("depois de escolher o horário vale o profissional daquele horário", () => {
    assert.match(src("components/booking/booking-flow.tsx"), /const who = chosen\?\.professional_id \?\? professionalId;/);
  });
});

describe("avisos e telas", () => {
  it("os três formulários que se recriam avisam por notificação", () => {
    for (const file of ["components/booking/booking-settings-form.tsx", "components/app/agenda-items-editor.tsx", "components/app/customer-anamnesis-tab.tsx"]) {
      assert.match(src(file), /toastOnSuccess\(/, file);
    }
  });
  it("encerrar pacote não pago avisa", () => {
    assert.match(src("components/app/package-admin-forms.tsx"), /ainda não foi paga/);
    assert.match(src("lib/packages/queries.ts"), /payment_status === "pending"/);
  });
  it("cortesia não aparece como paga nem com margem", () => {
    assert.match(src("components/app/sale-table.tsx"), /sale\.courtesy_reason \? <span/);
    assert.match(src("components/app/sale-summary-card.tsx"), /\{sale\.courtesy_reason \? null : \(/);
  });
  it("a aba Compras do cliente conta os itens", () => {
    const queries = src("lib/sales/queries.ts");
    const body = queries.slice(queries.indexOf("export async function listSalesByCustomer"));
    assert.match(body.slice(0, 800), /await attachItemCounts\(supabase, sales\);/);
  });
});
