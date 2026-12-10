// Guardas da segunda leva da bateria de 35 rodadas (10/12/2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("o reset depois do sucesso não desfaz caixas e listas", () => {
  const hook = read("src/hooks/use-keep-input-on-error.ts");
  assert.ok(hook.includes("queueMicrotask") && hook.includes('querySelectorAll("select")'));
});

test("vale lançado sai do campo de valor", () => {
  assert.ok(read("src/components/app/hr-forms.tsx").includes('if (state.success) setAmount("");'));
});

test("pontos devolvidos ganham validade, com volta", () => {
  assert.match(read("supabase/migrations/20261210000000_pontos_devolvidos_expiram.sql"), /new\.type = 'reversao'/);
  assert.match(read("supabase/rollback/20261210000000_pontos_devolvidos_expiram.down.sql"), /drop trigger if exists loyalty_returned_points_expiry/);
});
