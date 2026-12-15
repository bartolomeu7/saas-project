import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildFaqPageData, buildStructuredData, serializeJsonLd, structuredDataIds } from "../../src/lib/seo/structured-data.ts";
import { buildFaq } from "../../src/config/marketing.ts";
import { faqFacts, offerInputs } from "../../src/lib/billing/pricing-display.ts";

/** SEO — Etapa 5: dados estruturados (JSON-LD). Funções puras e verificações do código-fonte. */
const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const BACKSLASH = String.fromCharCode(92);

const INPUT = {
  origin: "https://primeges.com.br",
  name: "Prime Ges",
  description: "Sistema de gestão online para MEI e pequenos negócios.",
  logoPath: "/logo.png",
  logoSize: 512,
  featureNames: ["Clientes", "Produtos", "Serviços", "Vendas", "Fidelidade", "Caixa", "Estoque", "Financeiro"],
};

/** Todas as chaves (em qualquer profundidade) de um objeto JSON. */
function allKeys(value, out = new Set()) {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      allKeys(v, out);
    }
  }
  return out;
}

describe("buildStructuredData — conteúdo", () => {
  const graph = buildStructuredData(INPUT);
  const byType = Object.fromEntries(graph["@graph"].map((n) => [n["@type"], n]));

  it("é um único @graph do schema.org com exatamente Organization, WebSite e SoftwareApplication (sem duplicatas)", () => {
    assert.equal(graph["@context"], "https://schema.org");
    assert.deepEqual(graph["@graph"].map((n) => n["@type"]).sort(), ["Organization", "SoftwareApplication", "WebSite"]);
    const ids = graph["@graph"].map((n) => n["@id"]);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("identificadores @id estáveis, na mesma origem, e referências corretas entre os objetos", () => {
    const ids = structuredDataIds("https://primeges.com.br/");
    assert.deepEqual(ids, {
      website: "https://primeges.com.br/#website",
      organization: "https://primeges.com.br/#organization",
      software: "https://primeges.com.br/#software",
    });
    assert.equal(byType.Organization["@id"], ids.organization);
    assert.equal(byType.WebSite["@id"], ids.website);
    assert.equal(byType.SoftwareApplication["@id"], ids.software);
    assert.deepEqual(byType.WebSite.publisher, { "@id": ids.organization });
    assert.deepEqual(byType.SoftwareApplication.publisher, { "@id": ids.organization });
    assert.deepEqual(byType.SoftwareApplication.isPartOf, { "@id": ids.website });
  });

  it("todas as URLs usam a origem recebida (a canônica validada), sem barra final nem domínio alternativo", () => {
    for (const node of graph["@graph"]) if (node.url) assert.equal(node.url, "https://primeges.com.br");
    assert.deepEqual(byType.Organization.logo, { "@type": "ImageObject", url: "https://primeges.com.br/logo.png", width: 512, height: 512 });
    const text = JSON.stringify(graph);
    assert.ok(!/localhost|127\.0\.0\.1|vercel\.app/.test(text));
    const other = buildStructuredData({ ...INPUT, origin: "https://www.exemplo.com.br/" });
    assert.ok(JSON.stringify(other).includes("https://www.exemplo.com.br/#website"));
    assert.ok(!JSON.stringify(other).includes("primeges.com.br"));
  });

  it("Organization é só a MARCA: nome, URL e o arquivo oficial do logotipo", () => {
    assert.deepEqual(Object.keys(byType.Organization).sort(), ["@id", "@type", "logo", "name", "url"]);
    assert.equal(byType.Organization.name, "Prime Ges");
  });

  it("WebSite: nome, URL, idioma e publicadora", () => {
    assert.deepEqual(Object.keys(byType.WebSite).sort(), ["@id", "@type", "inLanguage", "name", "publisher", "url"]);
    assert.equal(byType.WebSite.inLanguage, "pt-BR");
  });

  it("SoftwareApplication: categoria de negócio, aplicação web, descrição da home e lista dos módulos disponíveis", () => {
    const s = byType.SoftwareApplication;
    assert.equal(s.applicationCategory, "BusinessApplication");
    assert.equal(s.operatingSystem, "Web");
    assert.equal(s.inLanguage, "pt-BR");
    assert.equal(s.description, INPUT.description);
    assert.deepEqual(s.featureList, INPUT.featureNames);
    assert.deepEqual(Object.keys(s).sort(), ["@id", "@type", "applicationCategory", "description", "featureList", "inLanguage", "isPartOf", "name", "operatingSystem", "publisher", "url"]);
  });

  it("NÃO contém preços, ofertas, avaliações, dados da empresa, redes sociais nem busca interna", () => {
    const forbidden = [
      "offers", "price", "priceCurrency", "priceSpecification", "lowPrice", "highPrice",
      "aggregateRating", "review", "reviewCount", "ratingValue", "ratingCount", "interactionStatistic", "award",
      "sameAs", "contactPoint", "address", "telephone", "email", "legalName", "taxID", "vatID", "iso6523Code", "foundingDate", "numberOfEmployees",
      "potentialAction", "screenshot", "downloadUrl", "installUrl",
    ];
    const keys = allKeys(graph);
    for (const key of forbidden) assert.ok(!keys.has(key), "propriedade proibida: " + key);
    const text = JSON.stringify(graph);
    assert.ok(!/BLOCKED|VALIDAÇÃO|R\$/.test(text), "sem marcadores pendentes nem moeda");
  });

  it("o resultado é JSON analisável e idêntico depois de serializar e analisar", () => {
    assert.deepEqual(JSON.parse(serializeJsonLd(graph)), graph);
  });
});

describe("serializeJsonLd — segurança dentro de <script>", () => {
  it("escapa <, > e & (um '</script>' no texto não consegue fechar a tag) e os separadores U+2028/U+2029", () => {
    const hostile = "</script><script>alert(1)</script><!-- & " + String.fromCharCode(0x2028) + String.fromCharCode(0x2029);
    const out = serializeJsonLd({ description: hostile });
    assert.ok(!/[<>&]/.test(out), "nenhum <, > ou & cru");
    assert.ok(!out.includes(String.fromCharCode(0x2028)) && !out.includes(String.fromCharCode(0x2029)));
    assert.ok(out.includes(BACKSLASH + "u003c") && out.includes(BACKSLASH + "u003e") && out.includes(BACKSLASH + "u0026"));
    assert.equal(JSON.parse(out).description, hostile, "ida e volta sem perda");
  });

  it("a saída para dados normais não muda o significado (acentos e aspas preservados)", () => {
    const value = { a: 'Gestão "simples" — pequenos negócios', n: 3, t: true, x: null };
    assert.deepEqual(JSON.parse(serializeJsonLd(value)), value);
  });
});

describe("Onde o JSON-LD é usado (código-fonte)", () => {
  const SRC = new URL("src/", root).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const slash = (value) => value.split(BACKSLASH).join("/");
  const rel = (f) => slash(f).replace(slash(SRC), "");
  const files = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
  const sourceFiles = files(SRC).filter((f) => /\.(tsx?|jsx?)$/.test(f));

  it("só a home e as páginas de dúvidas importam o componente JsonLd; ele não está no layout raiz, em páginas privadas, login ou cadastro", () => {
    const users = sourceFiles.filter((f) => /seo\/json-ld/.test(readFileSync(f, "utf8"))).map(rel);
    assert.deepEqual(users.sort(), ["app/(public)/blog/[slug]/page.tsx", "app/(public)/duvidas/[slug]/page.tsx", "app/(public)/duvidas/page.tsx", "app/(public)/page.tsx"]);
    const scripts = sourceFiles.filter((f) => /<script type="application\/ld\+json" dangerouslySetInnerHTML/.test(readFileSync(f, "utf8"))).map(rel);
    assert.deepEqual(scripts, ["components/seo/json-ld.tsx"]);
  });

  it("a home usa a origem validada, a mesma descrição da meta description e a lista de módulos disponíveis; ofertas e FAQ do mesmo catálogo", () => {
    const home = read("src/app/(public)/page.tsx");
    assert.match(home, /buildStructuredData\(\{[\s\S]*origin:\s*siteConfig\.url/);
    assert.match(home, /description:\s*SEO_DESCRIPTION/);
    assert.match(home, /featureNames:\s*AVAILABLE_FEATURE_NAMES/);
    assert.match(home, /logoPath:\s*"\/logo\.png"/);
    assert.match(home, /offers:\s*offerInputs\(catalog\)/);
    assert.match(home, /\bfaq,\r?\n/);
    assert.match(home, /<FaqList items=\{faq\} \/>/, "o FAQ do JSON-LD é a mesma lista exibida");
    assert.ok(!/aggregateRating|review|sameAs/.test(home.replace(/\/\/.*$/gm, "")));
    assert.equal((home.match(/<JsonLd /g) ?? []).length, 1, "um único bloco");
  });

  it("/duvidas gera o FAQPage da mesma lista que exibe, com um único bloco", () => {
    const page = read("src/app/(public)/duvidas/page.tsx");
    assert.match(page, /const faq = buildFaq\(faqFacts\(catalog\)\)/);
    assert.match(page, /buildFaqPageData\(\{ origin: siteConfig\.url, path: "\/duvidas", faq \}\)/);
    assert.match(page, /<FaqList items=\{faq\} \/>/);
    assert.equal((page.match(/<JsonLd /g) ?? []).length, 1);
  });

  it("o componente só serializa pelo serializador seguro", () => {
    const component = read("src/components/seo/json-ld.tsx");
    assert.match(component, /__html:\s*serializeJsonLd\(data\)/);
    assert.equal((component.match(/dangerouslySetInnerHTML/g) ?? []).length, 1);
  });

  it("o logotipo referenciado é o arquivo oficial (quadrado, ≥ 112 px, PNG com transparência)", () => {
    const b = readFileSync(new URL("public/logo.png", root));
    assert.equal(b.subarray(1, 4).toString("latin1"), "PNG");
    const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
    assert.equal(w, h);
    assert.ok(w >= 112);
    assert.equal(w, 512);
  });
});

describe("offers e FAQPage — só com dados do catálogo e das perguntas exibidas", () => {
  const CATALOG = [
    { name: "Teste Grátis", price: 0 },
    { name: "Mensal", price: 89 },
    { name: "Trimestral", price: 240 },
    { name: "Anual", price: 899 },
  ];
  const faq = buildFaq({ trialLabel: "15 dias", extraUsers: 2 });
  const graph = buildStructuredData({ ...INPUT, offers: CATALOG, faq });
  const software = graph["@graph"].find((n) => n["@type"] === "SoftwareApplication");

  it("uma Offer por plano com preço, moeda, nome e URL da página de preços (e nada mais)", () => {
    assert.deepEqual(software.offers.map((o) => [o.name, o.price]), [["Teste Grátis", "0.00"], ["Mensal", "89.00"], ["Trimestral", "240.00"], ["Anual", "899.00"]]);
    for (const offer of software.offers) {
      assert.deepEqual(Object.keys(offer).sort(), ["@type", "name", "price", "priceCurrency", "url"]);
      assert.equal(offer["@type"], "Offer");
      assert.equal(offer.priceCurrency, "BRL");
      assert.equal(offer.url, "https://primeges.com.br/precos");
    }
  });

  it("sem avaliações, reviews nem dados da empresa, mesmo com ofertas e FAQ", () => {
    const keys = allKeys(graph);
    for (const key of ["aggregateRating", "review", "reviewCount", "ratingValue", "ratingCount", "sameAs", "contactPoint", "address", "telephone", "email", "legalName", "taxID", "potentialAction"]) {
      assert.ok(!keys.has(key), "propriedade proibida: " + key);
    }
  });

  it("sem catálogo (ou com preço inválido) não há `offers`: nunca um preço inventado", () => {
    const none = buildStructuredData({ ...INPUT, offers: [] }) ["@graph"].find((n) => n["@type"] === "SoftwareApplication");
    assert.ok(!("offers" in none));
    const bad = buildStructuredData({ ...INPUT, offers: [{ name: "X", price: NaN }, { name: "Y", price: -1 }] })["@graph"].find((n) => n["@type"] === "SoftwareApplication");
    assert.ok(!("offers" in bad));
    assert.ok(!buildStructuredData({ ...INPUT, faq: [] })["@graph"].some((n) => n["@type"] === "FAQPage"));
  });

  it("o FAQPage da home é exatamente a lista de buildFaq (pergunta -> name, resposta -> text), na mesma ordem", () => {
    const page = graph["@graph"].find((n) => n["@type"] === "FAQPage");
    assert.equal(page["@id"], "https://primeges.com.br/#faq");
    assert.equal(page.url, "https://primeges.com.br");
    assert.equal(page.mainEntity.length, 13);
    page.mainEntity.forEach((q, i) => {
      assert.equal(q["@type"], "Question");
      assert.equal(q.name, faq[i].question);
      assert.equal(q.acceptedAnswer["@type"], "Answer");
      assert.equal(q.acceptedAnswer.text, faq[i].answer);
    });
    assert.deepEqual(new Set(graph["@graph"].map((n) => n["@id"])).size, graph["@graph"].length, "@id únicos");
  });

  it("o texto do teste grátis no FAQ segue o catálogo (15 dias), não um número fixo", () => {
    const answer = graph["@graph"].find((n) => n["@type"] === "FAQPage").mainEntity.find((q) => q.name === "Como funciona o teste grátis?").acceptedAnswer.text;
    assert.match(answer, /tem 15 dias de acesso gratuito/);
    const sem = buildFaq(faqFacts([]));
    assert.ok(!sem.find((q) => q.question === "Como funciona o teste grátis?").answer.includes("dias"));
  });

  it("/duvidas: FAQPage próprio, com @id e url da página e as mesmas perguntas", () => {
    const data = buildFaqPageData({ origin: "https://primeges.com.br/", path: "/duvidas", faq });
    assert.equal(data["@graph"].length, 1);
    const [page] = data["@graph"];
    assert.equal(page["@type"], "FAQPage");
    assert.equal(page["@id"], "https://primeges.com.br/duvidas#faq");
    assert.equal(page.url, "https://primeges.com.br/duvidas");
    assert.deepEqual(page.mainEntity, graph["@graph"].find((n) => n["@type"] === "FAQPage").mainEntity);
  });

  it("serializa com segurança e volta igual (nenhum < > & cru dentro do <script>)", () => {
    const out = serializeJsonLd(graph);
    assert.ok(!/[<>&]/.test(out));
    assert.deepEqual(JSON.parse(out), graph);
  });

  it("a oferta usa o mesmo catálogo da página: filtro do PricingGrid e preço que o cartão formata", () => {
    const row = (over) => ({ kind: "standard", price: 89, name: "Mensal", ...over });
    const catalog = [row({ kind: "trial", price: 0, name: "Teste Grátis" }), row({}), row({ kind: "custom", price: null, name: "Sob medida" }), row({ kind: "lifetime", price: null, name: "Vitalício" }), row({ price: "240.00", name: "Trimestral" })];
    assert.deepEqual(offerInputs(catalog), [{ name: "Teste Grátis", price: 0 }, { name: "Mensal", price: 89 }, { name: "Trimestral", price: 240 }]);
  });
});
