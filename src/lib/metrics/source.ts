/** Regras puras das métricas do site: o que se conta, de onde a pessoa veio e em que aparelho está. */

// Só as páginas do próprio site. Ficam de fora o sistema (/app, /admin) e as páginas dos clientes das empresas
// (/loja, /agendar): essas visitas não são tráfego do Prime Ges.
const PAGES = ["/precos", "/recursos", "/produto", "/para-quem-e", "/termos-de-uso", "/politica-de-privacidade", "/politica-de-reembolso", "/direitos-do-titular"];

/** Caminho a registrar, ou null quando a página não conta. Nunca inclui a parte depois do "?". */
export function sitePath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 200) return null;
  if (value === "/" || PAGES.includes(value)) return value;
  if (/^\/(duvidas|blog)(\/[a-z0-9-]+)?$/.test(value)) return value;
  // as etapas do login e do cadastro viram uma página só; a volta do login social não é uma visita
  const auth = /^\/(login|register)(\/[^?#]*)?$/.exec(value);
  return auth && !value.includes("sso-callback") ? `/${auth[1]}` : null;
}

const HOSTS: [RegExp, string][] = [
  [/^mail\.google\.|^com\.google\.android\.gm$|^outlook\.|^mail\.yahoo\./, "E-mail"],
  [/^gemini\.google\./, "Gemini"],
  [/(^|\.)google\.[a-z.]+$|^com\.google\.android\.googlequicksearchbox$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)(instagram\.com)$|^com\.instagram\.android$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$|^com\.facebook\./, "Facebook"],
  [/(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube$/, "YouTube"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/, "WhatsApp"],
  [/(^|\.)(twitter\.com|x\.com)$|^t\.co$/, "X (Twitter)"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "LinkedIn"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.com$/, "Yahoo"],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)claude\.ai$/, "Claude"],
];

// telas de login de terceiros: voltar delas não é "vir de" lugar nenhum
const LOGIN_HOSTS = /^(accounts\.google\.com|login\.microsoftonline\.com|login\.live\.com)$/;

const UTM: Record<string, string> = {
  instagram: "Instagram", ig: "Instagram", facebook: "Facebook", fb: "Facebook", youtube: "YouTube", yt: "YouTube",
  google: "Google", whatsapp: "WhatsApp", wpp: "WhatsApp", tiktok: "TikTok", bing: "Bing", linkedin: "LinkedIn",
  twitter: "X (Twitter)", x: "X (Twitter)", email: "E-mail",
};

export interface SourceInput {
  /** Primeira página aberta (e não uma navegação dentro do site). */
  entry: boolean;
  utm?: string | null;
  gclid?: boolean;
  fbclid?: boolean;
  referrerHost?: string | null;
  ownHost: string;
  userAgent: string;
}

/** De onde a pessoa veio. null = estava navegando dentro do próprio site. */
export function classifySource({ entry, utm, gclid, fbclid, referrerHost, ownHost, userAgent }: SourceInput): string | null {
  if (!entry) return null;
  // o endereço é escrito por quem quiser: só entra o que tem cara de marca de campanha ou de nome de site
  const tag = (utm ?? "").trim().toLowerCase();
  if (/^[a-z0-9][a-z0-9._-]{0,29}$/.test(tag)) return UTM[tag] ?? tag;
  if (gclid) return "Google (anúncio)";

  const host = (referrerHost ?? "").trim().toLowerCase().replace(/^www\./, "");
  if (host.length <= 60 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) {
    if (host === ownHost || host.endsWith(`.${ownHost}`) || LOGIN_HOSTS.test(host)) return null;
    return HOSTS.find(([pattern]) => pattern.test(host))?.[1] ?? host;
  }

  // os aplicativos muitas vezes não dizem de onde veio o clique, mas se identificam no navegador interno
  if (/Instagram/i.test(userAgent)) return "Instagram";
  if (/FBAN|FBAV/.test(userAgent)) return "Facebook";
  if (/TikTok|musical_ly|BytedanceWebview/i.test(userAgent)) return "TikTok";
  if (/LinkedInApp/i.test(userAgent)) return "LinkedIn";
  return fbclid ? "Facebook" : "Direto";
}

/** Robôs, monitores e pré-visualizadores de link não são visitantes. */
export function isBot(userAgent: string): boolean {
  return !userAgent || /bot\b|bots?[/;) ]|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|facebookexternalhit|preview|curl|wget|python|node-fetch|axios/i.test(userAgent);
}

export function deviceOf(userAgent: string): "celular" | "tablet" | "computador" {
  if (/ipad|tablet/i.test(userAgent) || (/android/i.test(userAgent) && !/mobi/i.test(userAgent))) return "tablet";
  return /mobi|iphone|android/i.test(userAgent) ? "celular" : "computador";
}
