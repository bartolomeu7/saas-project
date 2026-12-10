import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { saleCodeFilter } from "../../src/lib/sales/code.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("busca de venda aceita o código mostrado na lista, com ou sem #", () => {
  const filter = saleCodeFilter(" #8610FAE1 ");
  assert.equal(filter, "and(id.gte.8610fae1-0000-0000-0000-000000000000,id.lte.8610fae1-ffff-ffff-ffff-ffffffffffff)");
  assert.equal(saleCodeFilter("8610fae1"), filter);
  // nome de cliente, código incompleto e tentativa de injetar filtro não viram intervalo
  for (const other of ["Ana Paula", "8610fae", "8610fae11", "zzzzzzzz", "8610fae1),id.neq.x", ""]) assert.equal(saleCodeFilter(other), null);
});

test("filtro de datas de Vendas não repete period na URL", () => {
  assert.match(read("src/components/app/sale-filters.tsx"), /\["from", "to", "page", "period"\]\.includes\(key\)/);
});

test("período sem vendas não é tratado como empresa sem vendas", () => {
  assert.match(read("src/app/(app)/app/vendas/page.tsx"), /paymentStatus === "all" && period === "all" \?/);
});
