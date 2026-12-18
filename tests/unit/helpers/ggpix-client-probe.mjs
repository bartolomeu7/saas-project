// Sonda do cliente da GGPix, num processo filho com `--conditions=react-server` (exigência do pacote `server-only`).
// `fetch` é um dublê: nenhuma chamada de rede e nenhum dinheiro. Respostas copiadas dos exemplos de ggpixapi.com/docs.
process.env.GGPIX_API_KEY = "gg_FAKE_KEY_NOT_REAL";
process.env.GGPIX_API_BASE_URL = "https://ggpix.invalid/api/v1/";

const { createPixCharge, getTransaction, GGPixError, readConfig } = await import("../../../src/lib/ggpix/client.ts");

const calls = [];
let reply;
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), method: init.method, key: init.headers["X-API-Key"], hasSignal: init.signal instanceof AbortSignal, body: init.body ? JSON.parse(init.body) : null });
  return reply();
};
const json = (status, body) => () => new Response(JSON.stringify(body), { status });

const out = {};
async function run(name, handler, fn) {
  calls.length = 0;
  reply = handler;
  try {
    out[name] = { ok: true, value: await fn() };
  } catch (e) {
    out[name] = { ok: false, ours: e instanceof GGPixError, status: e?.status, message: String(e?.message) };
  }
  out[name].calls = [...calls];
}

const charge = { amount: 89.9, externalId: "11111111-2222-3333-4444-555555555555", description: "Prime Ges MONTHLY", payerName: "Maria Silva", payerDocument: "52998224725", webhookUrl: "https://primeges.com.br/api/webhooks/ggpix" };
await run("pix", json(201, { id: "tx_1", status: "PENDING", pixCode: "000201abc", pixCopyPaste: "000201abc" }), () => createPixCharge(charge));
await run("pixSemCodigo", json(201, { id: "tx_1" }), () => createPixCharge(charge));
await run("pix401", json(401, { error: "Unauthorized" }), () => createPixCharge(charge));
await run("pixIlegivel", () => new Response("<html>", { status: 200 }), () => createPixCharge(charge));
await run("status", json(200, { id: "tx_1", type: "PIX_IN", status: "COMPLETE", amount: 8990, externalId: charge.externalId, endToEndId: "E1" }), () => getTransaction("tx_1"));
await run("statusReais", json(200, { id: "tx_1", status: "COMPLETE", amount: 89.9 }), () => getTransaction("tx_1"));
await run("rede", () => { throw new TypeError("fetch failed"); }, () => getTransaction("tx_1"));
let semChave = false;
try { readConfig({}); } catch { semChave = true; }
out.config = { semChave, padrao: readConfig({ GGPIX_API_KEY: "x" }).baseUrl };

process.stdout.write(JSON.stringify(out));
