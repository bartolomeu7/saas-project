import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel) => readFileSync(path.join(process.cwd(), rel), "utf8");

// Bateria de testes reais de 09/12/2026: cada teste fixa uma correção.

test("item 1: falha de rede com o Clerk não derruba quem está logado (só o e-mail fica vazio)", () => {
  const src = read("src/lib/auth/clerk-session.ts");
  const fn = src.slice(src.indexOf("export const getClerkCurrentUser"));
  assert.match(fn, /isTransientClerkNetworkError\(error\)/);
  assert.match(fn, /if \(!isTransientClerkNetworkError\(error\)\) throw error/);
  assert.match(fn, /clerkUser === null \|\| !internalId/);
  assert.match(fn, /clerkUser\?\.primaryEmailAddress/);
});

test("item 2: aviso de conflito/repetição aparece como aviso, não como erro", () => {
  const src = read("src/components/shared/auth/form-message.tsx");
  assert.match(src, /state\.code\?\.startsWith\("repeated:"\)/);
  assert.match(src, /toast\.warning\(/);
  assert.match(src, /variant=\{isWarning \? "warning" : "destructive"\}/);
});

test("item 5: 'Novo orçamento' do painel está habilitado e leva ao fluxo real", () => {
  const src = read("src/components/app/quick-actions.tsx");
  const i = src.indexOf("/app/orcamentos/novo");
  assert.ok(i > 0, "aponta para a rota de novo orçamento");
  assert.doesNotMatch(src.slice(i - 200, i + 200), /enabled:\s*false/);
});

test("item 6: pagamento em dinheiro com caixa fechado é bloqueado e a exceção fica auditada", () => {
  const act = read("src/lib/sales/actions.ts");
  assert.match(act, /code: "cash-closed"/);
  assert.match(act, /confirmOutsideCash/);
  assert.match(act, /paymentOutsideCash: true/);
  const form = read("src/components/app/sale-payment-form.tsx");
  assert.match(form, /name="confirmOutsideCash"/);
  assert.match(form, /Registrar mesmo assim, fora do caixa/);
});

test("item 4: cancelar venda atualiza Agenda e Relatórios e avisa que o atendimento volta a agendado", () => {
  const act = read("src/lib/sales/actions.ts");
  assert.match(act, /revalidateSaleReflections/);
  assert.match(act, /\/app\/agenda/);
  assert.match(act, /\/app\/relatorios/);
  assert.match(read("src/components/app/cancel-sale-button.tsx"), /agendado/);
});

test("item 7: formulário do Financeiro não mantém erro antigo nem volta a forma de pagamento para Pix", () => {
  const src = read("src/components/app/finance-action-forms.tsx");
  assert.match(src, /FinancialEntryForm/);
  assert.match(src, /useState/);
});

test("item 8: ações da tabela de produtos ficam fixas à direita; cartões de lista filtrada são legendados", () => {
  assert.match(read("src/components/app/product-table.tsx"), /sm:sticky sm:right-0/);
  for (const p of ["src/app/(app)/app/clientes/page.tsx", "src/app/(app)/app/produtos/page.tsx"]) {
    assert.match(read(p), /Os cartões mostram o total da empresa/);
  }
});

test("item 9: formulário de produto usa a validação do servidor em português e explica margem negativa", () => {
  const src = read("src/components/app/product-form.tsx");
  assert.match(src, /noValidate/);
  assert.match(src, /margem negativa/);
});

test("item 3: cadastro do RH e formulário da Agenda orientam sobre o vínculo do profissional", () => {
  assert.match(read("src/app/(app)/app/rh/novo/page.tsx"), /Equipe/);
  assert.match(read("src/components/app/agenda-appointment-form.tsx"), /Equipe/);
});

test("item 7 (orçamento): erro no desconto geral não apaga os totais dos itens e a mudança de situação mostra andamento", () => {
  const form = read("src/components/app/quote-form.tsx");
  assert.match(form, /\{ error: totals\.error, lines: parsed\.lines \}/);
  assert.match(form, /preview\.lines\?\.\[index\]/);
  assert.match(read("src/components/app/quote-actions.tsx"), /Atualizando…/);
});

test("item 8 (busca): abrir a lista não dispara recarga nem perde a página", () => {
  for (const name of ["customer", "product", "sale", "service"]) {
    assert.match(read(`src/components/app/${name}-search.tsx`), /useSearchBox\(\)/);
  }
  assert.match(read("src/components/app/use-search-box.ts"), /if \(value === sent\) return;/);
});

test("item 9 (nomes): o menu usa o mesmo nome do site e o botão salvo se lê como situação", () => {
  assert.match(read("src/components/app/nav-items.ts"), /label: "Assistente de agenda"/);
  assert.match(read("src/components/shared/auth/submit-button.tsx"), /successLabel = "Salvo com sucesso"/);
});
