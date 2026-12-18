import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildWebhookUrl, mapGGPixStatus, parsePixInNotice, verifySignature } from "../../src/lib/ggpix/webhook.ts";

const SECRET = "segredo-falso-de-teste-123456";
const sign = (body, t, secret = SECRET) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

describe("webhook GGPix (funções puras)", () => {
  const body = '{"type":"PIX_IN","transactionId":"tx_1","status":"COMPLETE"}';
  const now = 1_800_000_000;

  it("aceita só a assinatura certa, do mesmo corpo, com até 5 minutos", () => {
    assert.equal(verifySignature(body, sign(body, now), SECRET, now + 300), true);
    assert.equal(verifySignature(body, sign(body, now), SECRET, now + 301), false, "velha");
    assert.equal(verifySignature(body, sign(body, now + 600), SECRET, now), false, "do futuro");
    assert.equal(verifySignature(`${body} `, sign(body, now), SECRET, now), false, "corpo alterado");
    assert.equal(verifySignature(body, sign(body, now, "outro"), SECRET, now), false, "outro segredo");
    for (const header of [null, "", "v1=abc", `t=${now},v1=zz`, `Bearer ${SECRET}`]) assert.equal(verifySignature(body, header, SECRET, now), false, String(header));
    assert.equal(verifySignature(body, sign(body, now, ""), "", now), false, "sem segredo");
  });

  it("só COMPLETE vira pago; desconhecido é ignorado", () => {
    assert.deepEqual(["COMPLETE", "PENDING", "FAILED", "CANCELED", "COMPLETED", undefined].map(mapGGPixStatus), ["paid", "pending", "failed", "cancelled", null, null]);
  });

  it("lê apenas avisos PIX_IN com transactionId", () => {
    assert.deepEqual(parsePixInNotice({ type: "PIX_IN", transactionId: "tx_1", externalId: "abc" }), { ok: true, transactionId: "tx_1", externalId: "abc" });
    assert.equal(parsePixInNotice({ type: "PIX_OUT", transactionId: "tx_1" }).reason, "not_pix_in");
    assert.equal(parsePixInNotice({ type: "PIX_IN" }).reason, "no_transaction");
    assert.equal(parsePixInNotice([]).reason, "not_object");
  });

  it("URL do webhook não leva segredo", () => {
    assert.equal(buildWebhookUrl("https://primeges.com.br"), "https://primeges.com.br/api/webhooks/ggpix");
    assert.equal(buildWebhookUrl(null), null);
  });
});

describe("cliente GGPix (fetch simulado)", () => {
  let r;
  before(() => {
    const probe = fileURLToPath(new URL("./helpers/ggpix-client-probe.mjs", import.meta.url));
    const child = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", "--conditions=react-server", probe], { encoding: "utf8" });
    assert.equal(child.status, 0, `sonda falhou: ${child.stderr}`);
    r = JSON.parse(child.stdout);
  });

  it("cria o Pix conforme a documentação, com o valor em centavos", () => {
    const c = r.pix.calls[0];
    assert.equal(c.url, "https://ggpix.invalid/api/v1/pix/in");
    assert.equal(c.method, "POST");
    assert.equal(c.key, "gg_FAKE_KEY_NOT_REAL");
    assert.equal(c.hasSignal, true);
    assert.deepEqual(c.body, { amountCents: 8990, description: "Prime Ges MONTHLY", payerName: "Maria Silva", payerDocument: "52998224725", externalId: "11111111-2222-3333-4444-555555555555", webhookUrl: "https://primeges.com.br/api/webhooks/ggpix" });
    assert.deepEqual(r.pix.value, { transactionId: "tx_1", pixCode: "000201abc" });
  });

  it("resposta incompleta, ilegível ou erro nunca vira cobrança, e a chave não vaza", () => {
    for (const k of ["pixSemCodigo", "pix401", "pixIlegivel"]) {
      assert.equal(r[k].ok, false, k);
      assert.equal(r[k].ours, true, k);
      assert.ok(!r[k].message.includes("FAKE_KEY"), k);
    }
    assert.equal(r.pix401.status, 401);
    assert.equal(r.rede.status, 0);
  });

  it("consulta devolve reais; valor que não é centavo inteiro fica nulo (o banco recusa o pago)", () => {
    assert.equal(r.status.calls[0].url, "https://ggpix.invalid/api/v1/transactions/tx_1");
    assert.equal(r.status.calls[0].method, "GET");
    assert.equal(r.status.value.amount, 89.9);
    assert.equal(r.status.value.status, "COMPLETE");
    assert.equal(r.statusReais.value.amount, null);
  });

  it("configuração: sem chave falha; domínio padrão", () => {
    assert.equal(r.config.semChave, true);
    assert.equal(r.config.padrao, "https://ggpixapi.com/api/v1");
  });
});
