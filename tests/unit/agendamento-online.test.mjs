import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  addDaysIso,
  bookingErrorMessage,
  cleanBookingName,
  isBookingSlug,
  isIsoDay,
  isUuid,
  maskPhone,
  normalizeBookingPhone,
} from "../../src/lib/booking/validate.ts";
import { approvedMessage, askMessage, bookingLink, bookingWhatsappUrl, firstName, formatPhone, formatWhen, refusedMessage } from "../../src/lib/booking/messages.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("WhatsApp: celular e fixo, com ou sem 55, só dígitos no resultado", () => {
  assert.equal(normalizeBookingPhone("(11) 98765-4321"), "5511987654321");
  assert.equal(normalizeBookingPhone("11987654321"), "5511987654321");
  assert.equal(normalizeBookingPhone("+55 (11) 98765-4321"), "5511987654321");
  assert.equal(normalizeBookingPhone("1133334444"), "551133334444");
});

test("WhatsApp: recusa o que o banco recusa", () => {
  for (const bad of ["", "abc", "12345", "11887654321", "01987654321", "5511", "551198765432101", "(11) 8765-43210"]) {
    assert.equal(normalizeBookingPhone(bad), null, bad);
  }
});

test("nome: tira quebras de linha e espaços repetidos; 2 a 80 letras", () => {
  assert.equal(cleanBookingName("  Maria \n  Souza "), "Maria Souza");
  assert.equal(cleanBookingName("A"), null);
  assert.equal(cleanBookingName("   "), null);
  assert.equal(cleanBookingName("a".repeat(81)), null);
  assert.equal(cleanBookingName("a".repeat(80))?.length, 80);
});

test("endereço, identificador e dia só aceitam o formato certo", () => {
  assert.equal(isBookingSlug("salao-ana-a1b2c3"), true);
  for (const bad of ["", "ab", "Salao-Ana", "salao_ana", "salao--ana", "-salao-ana", "../etc/passwd", "a".repeat(61), 5, null]) {
    assert.equal(isBookingSlug(bad), false, String(bad));
  }
  assert.equal(isUuid("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), true);
  assert.equal(isUuid("1; drop table"), false);
  assert.equal(isIsoDay("2026-12-31"), true);
  assert.equal(isIsoDay("2026-02-30"), false);
  assert.equal(isIsoDay("31/12/2026"), false);
});

test("soma de dias vira mês e ano", () => {
  assert.equal(addDaysIso("2026-12-28", 5), "2027-01-02");
  assert.equal(addDaysIso("2028-02-28", 1), "2028-02-29");
  assert.equal(addDaysIso("2026-12-01", 30), "2026-12-31");
});

test("mensagens dos erros do banco e número mascarado", () => {
  for (const code of ["closed", "invalid", "consent", "slot_unavailable", "duplicate", "phone_limit", "company_limit", "rate_limit"]) {
    assert.ok(bookingErrorMessage(code).length > 10, code);
  }
  assert.match(bookingErrorMessage("qualquer-outro"), /Não foi possível/);
  assert.equal(maskPhone("5511987654321"), "11 ****-4321");
});

test("a página pública não aparece em buscadores e só devolve 404 para o que não vale", () => {
  const page = read("src/app/(public)/agendar/[slug]/page.tsx");
  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /force-dynamic/);
  assert.match(page, /if \(!info\) notFound\(\)/);
  assert.match(page, /isBookingSlug\(slug\)/);
});

test("o envio descarta robô (campo-isca e tempo mínimo) e confere tudo antes de chamar o banco", () => {
  const actions = read("src/lib/booking/actions.ts");
  assert.match(actions, /formData\.get\("website"\)/);
  assert.match(actions, /MIN_FILL_MS/);
  assert.match(actions, /text\(formData\.get\("consent"\)\) !== "on"/);
  assert.match(actions, /normalizeBookingPhone/);
  const flow = read("src/components/booking/booking-flow.tsx");
  assert.match(flow, /name="website"/);
  assert.match(flow, /tabIndex=\{-1\}/);
  assert.match(flow, /name="consent"/);
});

test("o visitante só chega ao banco pelas funções públicas, com a chave de serviço, e o IP vira hash", () => {
  const server = read("src/lib/booking/public.ts");
  assert.match(server, /import "server-only"/);
  assert.match(server, /createAdminClient\(\)\.rpc\("public_booking_info"/);
  assert.match(server, /rpc\("public_booking_slots"/);
  assert.match(server, /rpc\("public_booking_request"/);
  assert.match(server, /createHmac\("sha256", secret\)/);
  assert.doesNotMatch(server, /p_ip:/);
});

test("dia e hora do pedido saem no horário de São Paulo, com o dia da semana", () => {
  // 13:00 UTC = 10:00 em São Paulo (sexta-feira, 04/12/2026)
  assert.equal(formatWhen("2026-12-04T13:00:00Z"), "sexta-feira, 04/12 às 10:00");
  // 02:30 UTC de sábado ainda é sexta à noite em São Paulo
  assert.equal(formatWhen("2026-12-05T02:30:00Z"), "sexta-feira, 04/12 às 23:30");
  assert.equal(formatWhen("2026-12-06T12:05:00Z"), "domingo, 06/12 às 09:05");
});

test("textos de WhatsApp usam o primeiro nome e os dados do pedido", () => {
  const c = { name: "  Maria Souza ", company: "Salão Ana", service: "Corte", when: "sexta-feira, 04/12 às 10:00" };
  assert.equal(firstName(c.name), "Maria");
  assert.match(approvedMessage(c), /^Olá, Maria! Aqui é Salão Ana\. Confirmamos o seu horário de Corte: sexta-feira, 04\/12 às 10:00/);
  assert.match(refusedMessage(c), /Não conseguimos atender o seu pedido de Corte para sexta-feira/);
  assert.match(askMessage(c), /Recebemos o seu pedido de Corte/);
  const url = bookingWhatsappUrl("5511987654321", "Olá, tudo bem? 100% & mais");
  assert.ok(url.startsWith("https://wa.me/5511987654321?text="));
  assert.ok(!url.includes(" ") && !url.includes("&"));
});

test("telefone formatado e endereço do link", () => {
  assert.equal(formatPhone("5511987654321"), "(11) 98765-4321");
  assert.equal(formatPhone("551133334444"), "(11) 3333-4444");
  assert.equal(bookingLink("https://primeges.com.br/", "salao-ana-a1b2c3"), "https://primeges.com.br/agendar/salao-ana-a1b2c3");
});

test("o painel é de dono e administrador e a fila é de toda a equipe", () => {
  const settings = read("src/app/(app)/app/configuracoes/agendamento-online/page.tsx");
  assert.match(settings, /if \(!canEditCompany\(role\)\) return <NoAccess/);
  const nav = read("src/lib/settings/nav.ts");
  assert.match(nav, /agendamento-online/);
  const queue = read("src/app/(app)/app/agenda/pedidos/page.tsx");
  assert.match(queue, /expire_booking_requests/);
  assert.doesNotMatch(queue, /NoAccess/);
  const actions = read("src/lib/booking/staff-actions.ts");
  for (const rpc of ["save_booking_settings", "approve_booking_request", "refuse_booking_request"]) assert.ok(actions.includes(`rpc("${rpc}"`), rpc);
  assert.match(actions, /isUuid/);
});
