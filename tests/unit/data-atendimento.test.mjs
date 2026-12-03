import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { daysBefore, MAX_BACKDATE_DAYS, shortDay } from "../../src/lib/agenda/late.ts";

/** Data do atendimento nas telas. As regras (papel, prazo, datas, caixa) são do banco: tests/sql/data_do_atendimento.sql. */
const src = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("atendimento atrasado — contas", () => {
  it("conta dias de calendário, atravessando mês e ano", () => {
    assert.equal(daysBefore("2026-12-02", "2026-12-03"), 1);
    assert.equal(daysBefore("2026-12-03", "2026-12-03"), 0);
    assert.equal(daysBefore("2026-10-04", "2026-12-03"), 60);
    assert.equal(daysBefore("2025-12-31", "2026-01-01"), 1);
    assert.equal(shortDay("2026-12-02"), "02/12");
  });

  it("o prazo da tela é o mesmo do banco", () => {
    const sql = readFileSync(new URL("../../supabase/migrations/20261203150000_data_do_atendimento.sql", import.meta.url), "utf8");
    assert.ok(sql.includes(`today_sao_paulo() - ${MAX_BACKDATE_DAYS} then`));
  });
});

describe("atendimento atrasado — telas", () => {
  const form = src("components/app/agenda-action-forms.tsx");

  it("D1: só dono/gerente, só dias anteriores, marcado por padrão", () => {
    assert.match(form, /const canBackdate = canCourtesy && late >= 1 && late <= MAX_BACKDATE_DAYS;/);
    assert.match(form, /const \[atDate, setAtDate\] = useState\(true\);/);
  });

  it("D3 e D4: pergunta quando recebeu e avisa que o dinheiro antigo não entra no caixa", () => {
    assert.match(form, /name="paidWhen"/);
    assert.match(form, /sem entrar no caixa de hoje/);
    assert.match(form, /method === "cash" && !registerOpen && !paysThen/);
  });

  it("a ação só pede 'recebido hoje' junto com a data do atendimento", () => {
    const actions = src("lib/agenda/actions.ts");
    assert.match(actions, /const paidToday = atServiceDate && textValue\(formData\.get\("paidWhen"\)\) === "today";/);
    assert.match(actions, /p_at_service_date: atServiceDate \|\| undefined/);
  });

  it("D7: a venda lançada depois diz quando foi lançada", () => {
    assert.match(src("app/(app)/app/vendas/[id]/page.tsx"), /Lançada em \{formatDate\(sale\.created_at\)\} com a data do atendimento/);
  });
});
