import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * SEO — Etapa 4 (intenção de busca e conteúdo comercial): verificações do código-fonte da home e do conteúdo.
 * O HTML gerado é conferido em tests/seo/rendered-html.test.mjs.
 */
const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const home = read("src/app/(public)/page.tsx");
const marketing = read("src/config/marketing.ts");
const sections = read("src/components/marketing/sections.tsx");

const HOME_TITLE = home.match(/const HOME_TITLE = "([^"]+)"/)?.[1] ?? "";
const HOME_DESCRIPTION = home.match(/const SEO_DESCRIPTION =\s*"([^"]+)"/)?.[1] ?? "";

describe("Título e descrição da home (Etapa 4)", () => {
  it("o título traz a categoria do produto e a marca, em tamanho razoável", () => {
    assert.ok(HOME_TITLE.length > 0);
    assert.match(HOME_TITLE, /Prime Ges/);
    assert.match(HOME_TITLE, /[Ss]istema de gestão/);
    assert.match(HOME_TITLE, /pequenas empresas/);
    assert.ok(HOME_TITLE.length <= 65, "tamanho " + HOME_TITLE.length);
  });

  it("a descrição explica produto, público e benefícios comprovados, sem promessas", () => {
    assert.ok(HOME_DESCRIPTION.length >= 110 && HOME_DESCRIPTION.length <= 170, "tamanho " + HOME_DESCRIPTION.length);
    for (const term of ["MEI", "pequenas empresas", "vendas", "caixa", "estoque", "clientes", "financeiro"]) assert.ok(HOME_DESCRIPTION.includes(term), term);
    assert.ok(!/garant|melhor|menor preço|grátis|aument|lucro|resultado/i.test(HOME_DESCRIPTION), "sem promessa nem condição comercial dinâmica");
    assert.ok(!/\d+[.,]\d{2}|R\$/.test(HOME_DESCRIPTION), "sem preços");
  });

  it("título e descrição alimentam og:title/og:description e o título é absoluto (sem repetir a marca pelo modelo)", () => {
    assert.match(home, /title:\s*\{\s*absolute:\s*HOME_TITLE\s*\}/);
    assert.match(home, /description:\s*SEO_DESCRIPTION/);
    assert.match(home, /openGraph:\s*publicOpenGraph\("\/",\s*\{\s*title:\s*HOME_TITLE,\s*description:\s*SEO_DESCRIPTION\s*\}\)/);
    assert.match(home, /alternates:\s*\{\s*canonical:\s*siteConfig\.url\s*\}/);
  });

  it("os metadados de login, cadastro e páginas legais não foram alterados nesta etapa (marca via modelo, descrições próprias)", () => {
    assert.match(read("src/app/(public)/login/page.tsx"), /title:\s*"Entrar"/);
    assert.match(read("src/app/(public)/register/page.tsx"), /title:\s*"Criar conta"/);
    for (const slug of ["termos-de-uso", "politica-de-privacidade", "politica-de-reembolso", "direitos-do-titular"]) {
      assert.match(read(`src/app/(public)/${slug}/page.tsx`), /openGraph:\s*publicOpenGraph\(/, slug);
    }
  });
});

describe("H1 e hierarquia", () => {
  it("há um único H1 na página e ele diz o que o produto é e para quem", () => {
    assert.equal((home.match(/<h1[\s>]/g) ?? []).length, 1);
    const h1 = home.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ?? "";
    assert.match(h1, /Sistema de gestão para pequenas empresas/);
    assert.match(h1, /da venda ao caixa/);
  });

  it("o H1 não repete a mesma palavra-chave de forma artificial", () => {
    const h1 = (home.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, " ").toLowerCase();
    for (const term of ["sistema", "gestão", "empresas"]) assert.ok((h1.match(new RegExp(term, "g")) ?? []).length <= 1, term);
  });
});

describe("Conteúdo comercial: só o que o produto comprovadamente faz", () => {
  const copy = home + "\n" + marketing;
  const withoutComments = copy.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("não anuncia nota fiscal, integrações, veículos/placa nem promessas de resultado ou de preço", () => {
    const forbidden = [
      /integra[çc][ãa]o|integra com|integrado a|API pública/i,
      /ve[íi]culos?\b/i,
      /\bplaca\b/i,
      /menor pre[çc]o|mais barato|melhor (sistema|pre[çc]o|do mercado)|n[úu]mero 1|l[íi]der/i,
      /aument(e|ar|o) (o )?(seu )?(faturamento|lucro|vendas)|lucre|dobre|garantid[oa]/i,
      // "Avaliações de clientes" pode aparecer como RECURSO do catálogo; o que não pode é prova social inventada (número, nota, elogio).
      /depoimento|clientes satisfeitos|mais de \d+|\d+ avalia[çc][õo]es|avalia[çc][õo]es (positivas|dos nossos|de \d)|\d[,.]?\d? estrelas/i,
    ];
    for (const re of forbidden) assert.ok(!re.test(withoutComments), "texto proibido: " + re);
  });

  it("toda menção a nota fiscal é uma NEGAÇÃO (o produto não emite)", () => {
    const sentences = withoutComments.split(/(?<=[.!?"])\s+/);
    for (const sentence of sentences.filter((s) => /nota fiscal|\bNF-?e\b|documentos? fiscais?/i.test(s))) {
      assert.match(sentence, /não (emite|substitui)/i, sentence.slice(0, 120));
    }
  });

  it("os segmentos citados correspondem a tipos de negócio do produto (enum business_type) e a lista da home é coerente", () => {
    const types = read("src/types/company.ts");
    for (const t of ["bakery", "car_wash", "automotive_detailing", "grocery", "restaurant", "snack_bar"]) assert.ok(types.includes(`"${t}"`), t);
    for (const name of ["Construção civil e obras", "Salões e barbearias", "Lojas de roupas", "Lanchonetes, pizzarias e hamburguerias", "Açaí e sobremesas", "Padarias", "Mercadinhos e mercearias", "Restaurantes", "Lava-rápidos", "Estética automotiva"]) {
      assert.ok(marketing.includes(`name: "${name}"`), name);
      assert.match(marketing, new RegExp(`name: "${name}",[\\s\\S]*?modules: \\[[^\\]]+\\]`), "módulos definidos para " + name);
    }
    assert.equal((marketing.match(/\n    routine: \[/g) ?? []).length, 10, "10 segmentos, cada um com a sua rotina");
  });

  it("só divulga módulos que o sistema tem (lista autorizada pelo dono em 25/11/2026; catálogo, pedidos e agendamento online em 15/12/2026)", () => {
    const available = [...marketing.matchAll(/\{ name: "([^"]+)", description: "[^"]+", icon: \w+, available: true \}/g)].map((m) => m[1]);
    assert.deepEqual(available, ["Clientes", "Produtos", "Serviços", "Vendas", "Fidelidade", "Caixa", "Estoque", "Financeiro", "Agenda", "Orçamentos", "Assistente de agenda", "Catálogo online", "Pedidos online", "Agendamento online", "Compras", "Fornecedores", "Relatórios", "Equipe", "RH"]);
    for (const name of available) assert.ok(marketing.includes(name.includes(" ") ? `"${name}": [` : `  ${name}: [`), "detalhes de " + name);
  });

  it("a home não contém preços fixos (planos e valores vêm do catálogo, na seção de planos)", () => {
    assert.ok(!/R\$\s*\d/.test(withoutComments));
    assert.match(home, /getPublicPlans\(\)/);
  });
});

describe("Links internos úteis", () => {
  it("há atalhos para planos, recursos, cadastro, regras de reembolso, termos e demais documentos", () => {
    for (const href of ['href="#precos"', 'href="#produto"', 'href="/produto"', 'href="/recursos"', 'href="/para-quem-e"', 'href="/precos"', 'href="/politica-de-reembolso"', 'href="/termos-de-uso"', 'href="/politica-de-privacidade"', 'href="/direitos-do-titular"', "siteConfig.links.register"]) {
      assert.ok((home + sections).includes(href), href);
    }
  });

  it("os destinos de âncora existem na própria página", () => {
    for (const id of ["precos", "recursos", "como-funciona", "produto", "segmentos", "faq"]) assert.ok(home.includes(`id="${id}"`), id);
  });

  it("as chamadas para ação existentes continuam (Criar conta, Ver como funciona, Entrar)", () => {
    for (const label of ["Criar conta", "Ver como funciona", "Entrar"]) assert.ok((home + sections).includes(label), label);
  });
});
