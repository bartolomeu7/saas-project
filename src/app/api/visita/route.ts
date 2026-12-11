import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { classifySource, deviceOf, isBot, sitePath } from "@/lib/metrics/source";
import { normalizeIp, readIpEnv, resolveAntifraudSecret, resolveClientIp } from "@/lib/security/client-ip";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const done = () => new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });

const text = (value: unknown) => (typeof value === "string" ? value : null);

/**
 * Registra uma visita (ou o "continuo aqui") de uma página pública. Sem cookie: o visitante é um código irreversível
 * que muda a cada dia; o endereço IP e o navegador não são gravados. Nunca devolve nada nem atrapalha a página.
 */
export async function POST(request: Request) {
  try {
    const headers = request.headers;
    // só o próprio site; navegadores antigos não mandam sec-fetch-site, mas mandam origin
    const ownHost = new URL(siteConfig.url).hostname.replace(/^www\./, "");
    const fetchSite = headers.get("sec-fetch-site");
    const sameSite = fetchSite ? fetchSite === "same-origin" : new URL(headers.get("origin") ?? "").hostname.replace(/^www\./, "") === ownHost;
    if (!sameSite) return done();
    const userAgent = (headers.get("user-agent") ?? "").slice(0, 400);
    if (isBot(userAgent)) return done();

    const raw = await request.text();
    if (raw.length > 1000) return done();
    const body = JSON.parse(raw) as Record<string, unknown>;
    const path = sitePath(body.path);
    const ip = resolveClientIp(headers, readIpEnv());
    const { secret } = resolveAntifraudSecret();
    if (!path || !ip || !secret) return done();

    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const daily = (value: string) => createHmac("sha256", secret).update(`visit:v1:${day}:${value}`).digest("hex").slice(0, 32);
    const network = daily(normalizeIp(ip));
    const visitor = daily(`${normalizeIp(ip)}:${userAgent}`);
    const country = (headers.get("cf-ipcountry") ?? "").toUpperCase();

    const { error } = await createAdminClient().rpc("record_site_visit", {
      p_visitor: visitor,
      p_network: network,
      p_path: path,
      p_source: classifySource({
        entry: body.entry === true,
        utm: text(body.utm),
        gclid: body.gclid === true,
        fbclid: body.fbclid === true,
        referrerHost: text(body.referrer),
        ownHost,
        userAgent,
      }),
      // XX = desconhecido e T1 = rede Tor, na marcação da Cloudflare
      p_country: /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null,
      p_device: deviceOf(userAgent),
      p_ping: body.ping === true,
    });
    if (error) console.error("[metricas] visita não registrada:", error.message);
  } catch {
    // métrica é melhor-esforço
  }
  return done();
}
