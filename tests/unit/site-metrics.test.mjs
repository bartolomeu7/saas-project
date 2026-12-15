import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const { classifySource, sitePath, isBot, deviceOf } = await import("../../src/lib/metrics/source.ts");
const read = (path) => readFileSync(path, "utf8");

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const from = (extra) => classifySource({ entry: true, ownHost: "primeges.com.br", userAgent: iphone, ...extra });

describe("métricas do site: regras puras", () => {
  it("só conta as páginas públicas do próprio site", () => {
    for (const path of ["/", "/precos", "/duvidas", "/blog", "/blog/como-fazer-inventario-de-estoque", "/duvidas/como-funciona", "/login", "/register"]) assert.ok(sitePath(path), path);
    assert.equal(sitePath("/login/factor-one"), "/login");
    for (const path of ["/app", "/admin/metrics", "/loja/padaria", "/agendar/salao", "/login/sso-callback", "/precos?x=1", "/qualquer", 7]) {
      assert.equal(sitePath(path), null, String(path));
    }
  });

  it("reconhece de onde a pessoa veio", () => {
    const cases = [
      [{ referrerHost: "www.google.com" }, "Google"],
      [{ referrerHost: "www.google.com.br" }, "Google"],
      [{ referrerHost: "l.instagram.com" }, "Instagram"],
      [{ referrerHost: "m.youtube.com" }, "YouTube"],
      [{ referrerHost: "www.bing.com" }, "Bing"],
      [{ referrerHost: "lm.facebook.com" }, "Facebook"],
      [{ referrerHost: "mail.google.com" }, "E-mail"],
      [{ referrerHost: "chatgpt.com" }, "ChatGPT"],
      [{ referrerHost: "blogdoze.com.br" }, "blogdoze.com.br"],
      [{ utm: "whatsapp" }, "WhatsApp"],
      [{ utm: "IG", referrerHost: "google.com" }, "Instagram"],
      [{ gclid: true, referrerHost: "google.com" }, "Google (anúncio)"],
      [{ userAgent: `${iphone} Instagram 300.0` }, "Instagram"],
      [{ fbclid: true }, "Facebook"],
      [{}, "Direto"],
    ];
    for (const [input, expected] of cases) assert.equal(from(input), expected, JSON.stringify(input));
  });

  it("navegação interna e volta do login não são origem", () => {
    assert.equal(classifySource({ entry: false, ownHost: "primeges.com.br", userAgent: iphone }), null);
    for (const referrerHost of ["primeges.com.br", "www.primeges.com.br", "clerk.primeges.com.br", "accounts.google.com"]) {
      assert.equal(from({ referrerHost }), null, referrerHost);
    }
    assert.equal(from({ referrerHost: "falsoprimeges.com.br" }), "falsoprimeges.com.br");
  });

  it("texto inventado no endereço não vira origem", () => {
    assert.equal(from({ utm: "<script>alert(1)</script>" }), "Direto");
    assert.equal(from({ utm: "compre agora aqui" }), "Direto");
    assert.equal(from({ utm: "x".repeat(31) }), "Direto");
    assert.equal(from({ utm: "panfleto-natal" }), "panfleto-natal");
    assert.equal(from({ referrerHost: "um texto qualquer" }), "Direto");
  });

  it("o limite vale por conexão e o pedido precisa ser do próprio site", () => {
    const route = read("src/app/api/visita/route.ts");
    assert.ok(route.includes("p_network: network"));
    assert.ok(route.includes('headers.get("origin")'));
  });

  it("separa robôs e aparelhos", () => {
    for (const bot of ["", "Googlebot/2.1 (+http://www.google.com/bot.html)", "facebookexternalhit/1.1", "curl/8.0", "Mozilla/5.0 HeadlessChrome/120"]) assert.ok(isBot(bot), bot);
    assert.ok(!isBot(iphone));
    assert.equal(deviceOf(iphone), "celular");
    assert.equal(deviceOf("Mozilla/5.0 (iPad; CPU OS 18_0)"), "tablet");
    assert.equal(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "computador");
  });

  it("sem cookie, sem IP gravado, e só administrador lê", () => {
    const beacon = read("src/components/site-beacon.tsx");
    assert.ok(!/document\.cookie|localStorage|sessionStorage/.test(beacon));
    assert.ok(beacon.includes('credentials: "omit"'));
    const sql = read("supabase/migrations/20261215000000_site_metrics.sql");
    assert.ok(!/\bip\b\s+(text|inet)|user_agent/.test(sql));
    assert.match(sql, /if not public\.is_platform_admin\(\) then/);
    assert.match(sql, /revoke all on function public\.record_site_visit\([^)]*\) from public, anon, authenticated;/);
    assert.match(read("src/app/admin/metrics/page.tsx"), /requirePlatformAdmin\(\)/);
    assert.ok(existsSync("supabase/rollback/20261215000000_site_metrics.down.sql"));
  });
});
