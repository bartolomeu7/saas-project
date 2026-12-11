"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { sitePath } from "@/lib/metrics/source";

const EVERY_MS = 60_000;
/** Falso só até a primeira página desta aba: é nela que vale "de onde a pessoa veio". */
let entered = false;

function send(body: Record<string, unknown>) {
  void fetch("/api/visita", { method: "POST", body: JSON.stringify(body), keepalive: true, credentials: "omit" }).catch(() => {});
}

/** Conta as visitas das páginas públicas. Não grava cookie nem nada no navegador. */
export function SiteBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    const entry = !entered;
    entered = true;
    const path = sitePath(pathname);
    if (!path) return;

    const query = new URLSearchParams(window.location.search);
    let referrer = "";
    try {
      // só o nome do site de origem, nunca o endereço completo
      referrer = document.referrer ? new URL(document.referrer).host : "";
    } catch {
      // origem ilegível: conta como direta
    }
    send(entry ? { path, entry, referrer, utm: query.get("utm_source"), gclid: query.has("gclid"), fbclid: query.has("fbclid") } : { path });

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") send({ path, ping: true });
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, [pathname]);

  return null;
}
