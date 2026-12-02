import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MAX_IMPORT, normalizeBirthDate, parseCsv, phoneKey, planImport, rowsFromCsv } from "../../src/lib/customers/import.ts";

const TODAY = "2026-12-02";

describe("importar clientes — planilha", () => {
  it("lê CSV com ; BOM, aspas e CRLF", () => {
    const csv = '﻿Nome;Telefone\r\n"Silva; Ana";(11) 91234-5678\r\n"Maria ""Mi"""; 11 99999-0000\r\n';
    assert.deepEqual(parseCsv(csv), [["Nome", "Telefone"], ["Silva; Ana", "(11) 91234-5678"], ['Maria "Mi"', " 11 99999-0000"]]);
  });

  it("acha as colunas pelo cabeçalho (qualquer ordem e acento)", () => {
    const rows = rowsFromCsv("Telefone,E-mail,Nome,Data de Nascimento\n11911112222,a@b.co,Ana,05/03/1990");
    assert.deepEqual(rows, [{ name: "Ana", phone: "11911112222", email: "a@b.co", birthDate: "05/03/1990" }]);
  });

  it("sem cabeçalho usa nome e telefone", () => {
    assert.deepEqual(rowsFromCsv("Ana;11911112222"), [{ name: "Ana", phone: "11911112222", email: "", birthDate: "" }]);
  });
});

describe("importar clientes — prévia", () => {
  const ok = (name, phone, extra = {}) => ({ name, phone, ...extra });

  it("separa novos, repetidos (no banco e na lista) e inválidos", () => {
    const existing = new Set([phoneKey("(11) 91111-2222")]);
    const plan = planImport(
      [ok("Ana", "11 91111-2222"), ok("Bia", "+55 11 92222-3333"), ok("Bia Repetida", "11922223333"), ok("", "11933334444"), ok("Cris", "123"), ok("Dani", "11944445555", { email: "x" }), ok("Edu", "11955556666", { birthDate: "31/02/2000" })],
      existing,
      TODAY,
    );
    assert.deepEqual(plan.ready.map((r) => r.name), ["Bia"]);
    assert.deepEqual(plan.duplicates.map((r) => r.name), ["Ana", "Bia Repetida"]);
    assert.deepEqual(plan.invalid.map((i) => i.reason), ["nome inválido", "telefone inválido ou ausente", "e-mail inválido", "data de nascimento inválida"]);
  });

  it("compara pelos 11 últimos dígitos (com ou sem +55)", () => {
    assert.equal(phoneKey("+55 (11) 91234-5678"), phoneKey("11912345678"));
  });

  it("limita a MAX_IMPORT e conta o excesso", () => {
    const rows = Array.from({ length: MAX_IMPORT + 7 }, (_, i) => ok(`Cliente ${i}`, `119${String(i).padStart(8, "0")}`));
    const plan = planImport(rows, new Set(), TODAY);
    assert.equal(plan.ready.length, MAX_IMPORT);
    assert.equal(plan.overLimit, 7);
  });

  it("nascimento: aceita BR e ISO, recusa futuro e data impossível", () => {
    assert.equal(normalizeBirthDate("05/03/1990", TODAY), "1990-03-05");
    assert.equal(normalizeBirthDate("1990-03-05", TODAY), "1990-03-05");
    assert.equal(normalizeBirthDate("", TODAY), "");
    assert.equal(normalizeBirthDate("2027-01-01", TODAY), null);
    assert.equal(normalizeBirthDate("31/02/2000", TODAY), null);
  });
});

describe("importar clientes — ação", () => {
  const source = readFileSync(new URL("../../src/lib/customers/actions.ts", import.meta.url), "utf8");
  it("refaz as regras no servidor e usa só a empresa do usuário", () => {
    const body = source.slice(source.indexOf("export async function importCustomersAction"));
    assert.match(body, /getCurrentCompany\(\)/);
    assert.match(body, /planImport\(rows, await existingPhoneKeys\(current\.company\.id\)\)/);
    assert.match(body, /customerSchema\.safeParse/);
    assert.match(body, /company_id: current\.company\.id/);
    assert.doesNotMatch(body, /formData|company_id: rows/);
  });
});
