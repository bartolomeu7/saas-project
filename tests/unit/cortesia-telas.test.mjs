import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/** Cortesia nas telas. As regras de dinheiro são do banco (tests/sql/cortesia.sql). */
const src = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("cortesia nas telas", () => {
  it("a cortesia nunca é lembrada como forma de recebimento padrão", () => {
    const form = src("components/app/agenda-action-forms.tsx");
    assert.match(form, /if \(value === "courtesy"\) return;\n    try \{/);
    assert.doesNotMatch(form, /value: "courtesy"/); // fora da lista que a leitura do armazenamento aceita
  });

  it("só dono e gerente veem a opção", () => {
    assert.match(src("components/app/agenda-action-forms.tsx"), /canCourtesy \? <option value="courtesy">/);
    assert.match(src("app/(app)/app/agenda/page.tsx"), /canCourtesy: current\.role === "owner" \|\| current\.role === "admin"/);
    assert.match(src("app/(app)/app/vendas/[id]/page.tsx"), /\{canCourtesy && \(/);
  });

  it("concluir atendimento como cortesia manda o motivo e nenhum pagamento", () => {
    const actions = src("lib/agenda/actions.ts");
    assert.match(actions, /const method = \(courtesy \? undefined : rawMethod \|\| undefined\)/);
    assert.match(actions, /p_courtesy_reason: courtesy \? reason : undefined/);
    assert.match(actions, /reason\.length < 3 \|\| reason\.length > 200/);
  });

  it("venda de cortesia não mostra pagamento e pode ser cancelada", () => {
    const page = src("app/(app)/app/vendas/[id]/page.tsx");
    assert.match(page, /!isCourtesy && \(sale\.status !== "cancelled" \|\| sale\.payments\.length > 0\) && \(/);
    assert.match(page, /\(isCompleted \|\| isCourtesy\) && canManage/);
  });

  it("o abatimento da cortesia não aparece como desconto manual", () => {
    assert.match(src("components/app/sale-summary-card.tsx"), /sale\.courtesy_reason \? "Cortesia" : "Desconto manual"/);
  });

  it("os relatórios mostram a cortesia à parte do faturamento", () => {
    assert.match(src("lib/reports/summary.ts"), /courtesyValue: number\(raw\.courtesy_value\)/);
    assert.match(src("app/(app)/app/relatorios/page.tsx"), /fora do faturamento/);
    assert.match(src("lib/reports/csv.ts"), /"Cortesias"/);
  });
});
