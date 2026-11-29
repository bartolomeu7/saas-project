import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { MAX_TEMPLATE_LENGTH, MESSAGE_KINDS, PLACEHOLDER_HELP, renderTemplate, unknownPlaceholders } from "../../src/lib/messages/templates.ts";
import { whatsappNotice } from "../../src/lib/agenda/whatsapp.ts";
import { chargeMessage, groupByCustomer } from "../../src/lib/finance/collections.ts";
import { birthdayLink } from "../../src/lib/customers/birthdays.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const textOf = (href) => new URL(href).searchParams.get("text");

test("os textos padrão só usam marcadores do próprio tipo, com ajuda e amostra para cada um", () => {
  assert.deepEqual(MESSAGE_KINDS.map((k) => k.kind), ["confirmation", "reminder", "charge", "birthday"]);
  for (const info of MESSAGE_KINDS) {
    assert.deepEqual(unknownPlaceholders(info.kind, info.defaultBody), [], info.kind);
    assert.ok(info.defaultBody.length <= MAX_TEMPLATE_LENGTH);
    for (const name of info.placeholders) {
      assert.ok(PLACEHOLDER_HELP[name], name);
      if (name !== "empresa") assert.ok(info.sample[name], `${info.kind}: amostra de ${name}`);
    }
  }
});

test("preenchimento: troca os marcadores, cobre dado ausente e não mexe no que não conhece", () => {
  assert.equal(renderTemplate("{nome}: {servico} com {profissional}", { nome: "Ana", servico: "", profissional: null }), "Ana: atendimento com nossa equipe");
  assert.equal(renderTemplate("Olá, {nome}! Tudo bem, {nome}?", {}), "Olá! Tudo bem?");
  assert.equal(renderTemplate("{nome} {desconto} {__proto__} {constructor}", { nome: "Ana" }), "Ana {desconto} {__proto__} {constructor}");
  // o valor entra como texto, mesmo com cifrão ou chaves
  assert.equal(renderTemplate("{total} {nome}", { total: "R$ 1", nome: "$& {empresa}" }), "R$ 1 $& {empresa}");
});

test("marcador que o tipo não preenche é apontado uma vez", () => {
  assert.deepEqual(unknownPlaceholders("birthday", "{nome} {total} {total} {Nome}"), ["total", "Nome"]);
  assert.deepEqual(unknownPlaceholders("charge", "{itens} {total} {serviço}"), ["serviço"]);
});

const appointment = {
  status: "scheduled",
  starts_at: "2026-12-04T17:30:00Z",
  customer_id: "c1",
  customer_name: "Maria Souza",
  customer_whatsapp: "5511999990000",
  service_name: "Corte",
  professional_name: null,
};

test("agenda usa o texto da empresa para o tipo certo; sem ele, o padrão continua igual", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const templates = { confirmation: "Oi {nome}, {servico} {quando} com {profissional}. {empresa}" };
  assert.equal(textOf(whatsappNotice(appointment, "Studio", now, templates).href), "Oi Maria, Corte sexta-feira, 04/12 às 14:30 com nossa equipe. Studio");
  assert.equal(
    textOf(whatsappNotice({ ...appointment, status: "confirmed" }, "Studio", now, templates).href),
    "Olá, Maria! Aqui é Studio. Lembrete do seu horário de Corte: sexta-feira, 04/12 às 14:30. Até lá!"
  );
});

test("cobrança e aniversário usam o texto da empresa", () => {
  const debt = groupByCustomer([
    { sale_id: "s", customer_id: "c", customer_name: "João Lima", customer_whatsapp: "5511999990000", items: "Cera", sold_at: "2026-11-10T12:00:00Z", due_date: null, total_amount: 5, paid_amount: 0, outstanding_amount: 5, payment_status: "pending" },
  ])[0];
  assert.match(chargeMessage(debt, "Lava", "{nome}, deve {total}:\n{itens}"), /^João, deve R\$\s5,00:\n• 10\/11\/2026 \(Cera\): R\$\s5,00$/);
  assert.equal(textOf(birthdayLink("5511999990000", "Ana Souza", "Lava", "Viva, {nome}! {empresa}")), "Viva, Ana! Lava");
});

test("salvar confere tipo, tamanho, marcadores e papel antes do banco; a tela é só de dono e administrador", () => {
  const action = read("src/lib/messages/actions.ts");
  for (const check of [/messageKind\(/, /MAX_TEMPLATE_LENGTH/, /unknownPlaceholders\(/, /canEditCompany\(current\.role\)/, /rpc\("set_message_template"/]) assert.match(action, check);
  assert.match(read("src/app/(app)/app/configuracoes/mensagens/page.tsx"), /if \(!canEditCompany\(role\)\) return <NoAccess/);
  // a tela de edição não pode mostrar o padrão como se fosse o salvo quando a leitura falha
  assert.match(read("src/app/(app)/app/configuracoes/mensagens/page.tsx"), /getMessageTemplates\(company\.id, true\)/);
  const down = read("supabase/rollback/20261128210000_mensagens_prontas.down.sql");
  assert.match(down, /drop table if exists public\.company_message_templates/);
});
