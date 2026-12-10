import { test } from "node:test";
import assert from "node:assert/strict";
import { saleBalanceDue } from "../../src/types/sale.ts";

test("saleBalanceDue: só pagamento pago abate, sem erro de centavos nem saldo negativo", () => {
  const pay = (amount, status = "paid") => ({ amount, status });
  assert.equal(saleBalanceDue(149.8, [pay(100)]), 49.8);
  assert.equal(saleBalanceDue(149.8, [pay(100), pay(49.8)]), 0);
  assert.equal(saleBalanceDue(0.3, [pay(0.1), pay(0.2)]), 0);
  assert.equal(saleBalanceDue(230, [pay(230, "refunded")]), 230);
  assert.equal(saleBalanceDue(10, [pay(12)]), 0);
});
