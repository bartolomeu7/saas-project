import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BLOG_CATEGORIES, POSTS, getPost, latestPosts, relatedPosts, splitLinks } from "../../src/content/blog.ts";
import { AUTOMOTIVA_MD } from "../../src/content/blog-automotiva.ts";
import { CARDAPIO_MD } from "../../src/content/blog-cardapio.ts";
import { ROUPAS_MD } from "../../src/content/blog-roupas.ts";
import { DORES_MEI_MD } from "../../src/content/blog-dores-mei.ts";
import { ERP_MD } from "../../src/content/blog-erp.ts";
import { ERP_MEI_MD } from "../../src/content/blog-erp-mei.ts";
import { ERP_PRECO_MD } from "../../src/content/blog-erp-preco.ts";
import { ERP_VALE_A_PENA_MD } from "../../src/content/blog-erp-vale-a-pena.ts";
import { FLUXO_CAIXA_MD } from "../../src/content/blog-fluxo-caixa.ts";
import { LEMBRETE_MD } from "../../src/content/blog-lembrete.ts";
import { OBRA_MD } from "../../src/content/blog-obra.ts";
import { getDoubt } from "../../src/content/duvidas.ts";
import { REFORMA_MD } from "../../src/content/blog-reforma.ts";
import { PRECO_DE_VENDA_MD } from "../../src/content/blog-preco-de-venda.ts";
import { SALAO_MD } from "../../src/content/blog-salao.ts";
import { bodyText, faqOf, parseMarkdown, readingMinutes, slugify } from "../../src/lib/blog/markdown.ts";
import { MAX_IMAGE_BYTES, detectImageType, parsePostFields } from "../../src/lib/blog/post-form.ts";

/** Blog: cada artigo precisa ser único, honesto e ligado ao resto do site. */
const read = (file) => readFileSync(new URL("../../" + file, import.meta.url), "utf8");
const everyPage = ["/", "/recursos", "/produto", "/para-quem-e", "/precos", "/duvidas", "/blog", "/termos-de-uso", "/politica-de-privacidade", "/politica-de-reembolso", "/direitos-do-titular"];
const textOf = (post) => bodyText(post.body);

describe("conteúdo do blog", () => {
  it("endereços, títulos e descrições são únicos; categorias existem; tamanhos de resultado de busca", () => {
    assert.ok(POSTS.length >= 4);
    for (const field of ["slug", "title", "metaTitle", "description"]) assert.equal(new Set(POSTS.map((p) => p[field])).size, POSTS.length, field);
    for (const p of POSTS) {
      assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
      assert.ok(BLOG_CATEGORIES.some((c) => c.slug === p.category), p.slug + ": categoria");
      assert.ok(p.metaTitle.length <= 60, `${p.slug}: título com ${p.metaTitle.length}`);
      assert.ok(p.summary.length <= 140, `${p.slug}: resumo com ${p.summary.length}`);
      assert.ok(p.description.length >= 110 && p.description.length <= 170, `${p.slug}: descrição com ${p.description.length}`);
      assert.match(p.publishedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(p.coverAlt.length >= 15, p.slug + ": texto alternativo da imagem");
      assert.ok(p.body.length >= 5, p.slug);
    }
    for (const c of BLOG_CATEGORIES) assert.ok(POSTS.some((p) => p.category === c.slug), "categoria sem artigo: " + c.slug);
  });

  it("artigos relacionados existem; links no texto são só do próprio site e apontam para páginas ou âncoras reais", () => {
    for (const p of POSTS) {
      assert.ok(p.related.length >= 1);
      for (const slug of p.related) assert.ok(getPost(slug) && slug !== p.slug, `${p.slug} → ${slug}`);
      for (const part of splitLinks(textOf(p))) {
        if (!("href" in part)) continue;
        const [path, anchor] = part.href.split("#");
        assert.ok(everyPage.includes(path) || getPost(path.replace(/^\/blog\//, "")) || getDoubt(path.replace(/^\/duvidas\//, "")), `${p.slug}: link ${part.href}`);
        if (anchor) assert.ok(read("src/config/marketing.ts").includes(`id: "${anchor}"`), `${p.slug}: âncora #${anchor}`);
      }
      assert.ok(splitLinks(textOf(p)).some((part) => "href" in part), p.slug + ": pelo menos um link interno");
    }
  });

  it("não promete o que o produto não faz: sem preço escrito, superlativo ou nota fiscal afirmada", () => {
    for (const p of POSTS) {
      const all = JSON.stringify(p);
      // preço escrito só no artigo "quanto custa", com os valores publicados em /precos
      if (p.slug !== "quanto-custa-um-erp-para-pequenas-empresas") assert.doesNotMatch(all, /R\$\s*\d/, p.slug);
      assert.doesNotMatch(all, /o melhor|número 1|l[íi]der|garantid|mais barato|depoimento|integra[çc][ãa]o com|integrado (a|com)|aumente (o )?(seu )?(faturamento|lucro)/i, p.slug);
      // o artigo da reforma fala de obrigação legal ("Nota Fiscal Fácil"): ali a regra vale para as frases sobre o sistema
      const invoices = all.split(/(?<=[.!?])\s+/).filter((s) => /nota fiscal|cupom fiscal/i.test(s));
      const aboutUs = p.slug === "reforma-tributaria-mei-e-pequenas-empresas" ? invoices.filter((s) => /prime ges|o sistema/i.test(s)) : invoices;
      for (const sentence of aboutUs) assert.match(sentence, /não (emite|substitui)/i, sentence.slice(0, 100));
    }
  });

  it("splitLinks separa texto e link e ignora endereço externo", () => {
    assert.deepEqual(splitLinks("a [b](/c) d"), [{ text: "a " }, { text: "b", href: "/c" }, { text: " d" }]);
    assert.deepEqual(splitLinks("a [b](https://x.com)"), [{ text: "a [b](https://x.com)" }]);
  });

  it("os mais recentes vêm primeiro e a home mostra 3", () => {
    const [first, second] = latestPosts();
    assert.ok(first.publishedAt >= second.publishedAt);
    assert.equal(latestPosts(3).length, 3);
    assert.match(read("src/app/(public)/page.tsx"), /getAllPosts\(\)\)\.slice\(0, 3\)/);
  });

  it("menu, rodapé e sitemap apontam para /blog", () => {
    assert.match(read("src/config/marketing.ts"), /label: "Conteúdo", href: "\/blog"/);
    assert.match(read("src/components/marketing/site-footer.tsx"), /label: "Conteúdo", href: "\/blog"/);
    assert.match(read("src/app/sitemap.ts"), /posts\.map/);
  });

  it("relacionados: até 3, sem o próprio artigo, indicados primeiro e depois a mesma categoria", () => {
    for (const p of POSTS) {
      const rel = relatedPosts(p);
      assert.equal(rel.length, 3, p.slug);
      assert.ok(!rel.includes(p));
      assert.equal(new Set(rel).size, 3);
    }
    const [first] = POSTS;
    assert.equal(relatedPosts(first)[0].slug, first.related[0]);
  });
});

describe("formato do texto dos artigos", () => {
  it("lê subtítulo, lista, mensagem pronta, tabela e imagem", () => {
    const blocks = parseMarkdown("## Um título?\n\nTexto **forte** [link](/recursos).\n\n- a\n- b\n\n1. um\n2. dois\n\n> oi {nome}\n> tudo bem?\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n![alt](img:2)\n\n### Pergunta?");
    assert.deepEqual(blocks[0], { h2: "Um título?", id: "um-titulo" });
    assert.deepEqual(blocks.slice(1).map((b) => Object.keys(b)[0]), ["p", "ul", "ol", "quote", "table", "img", "h3"]);
    assert.deepEqual(blocks[4], { quote: ["oi {nome}", "tudo bem?"] });
    assert.deepEqual(blocks[5], { table: { head: ["A", "B"], rows: [["1", "2"]] } });
    assert.deepEqual(blocks[6], { img: 2 });
  });

  it("ids dos subtítulos são únicos e sem acento; slugify limpa o texto", () => {
    const ids = parseMarkdown("## Ação\n\nx\n\n## Ação").filter((b) => "h2" in b).map((b) => b.id);
    assert.deepEqual(ids, ["acao", "acao-2"]);
    assert.equal(slugify("  Mensagem de lembrete: já pronto! "), "mensagem-de-lembrete-ja-pronto");
  });

  it("o FAQ vem da seção Perguntas frequentes", () => {
    const faq = faqOf(parseMarkdown("## Perguntas frequentes\n\n### Posso?\n\nPode.\n\n### Devo?\n\nTalvez.\n\n## Fim\n\n### Fora?\n\nNão."));
    assert.deepEqual(faq, [{ question: "Posso?", answer: "Pode." }, { question: "Devo?", answer: "Talvez." }]);
  });
});

describe("artigo de ERP para pequenas empresas", () => {
  const post = getPost("erp-para-pequenas-empresas");

  it("palavra-chave no endereço, títulos, descrição e subtítulos; tamanho combinado; diz o limite", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /ERP para pequenas empresas/);
    assert.ok(post.body.filter((block) => block.h2?.includes("ERP")).length >= 4);
    assert.ok(ERP_MD.length >= 7500 && ERP_MD.length <= 9500, "tamanho " + ERP_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    assert.match(textOf(post), /não emite nota fiscal/);
  });
});

describe("artigo de preço de venda", () => {
  const post = getPost("como-calcular-o-preco-de-venda");

  it("palavra-chave nos títulos e subtítulos; tamanho combinado; FAQ e 3 imagens", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /como calcular o preço de venda/i);
    assert.ok(post.body.filter((block) => block.h2?.includes("preço de venda")).length >= 4);
    assert.ok(PRECO_DE_VENDA_MD.length >= 7500 && PRECO_DE_VENDA_MD.length <= 9000, "tamanho " + PRECO_DE_VENDA_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
  });

  it("as contas do exemplo fecham: partes do preço e tabela de markup", () => {
    const [parts, markups] = post.body.filter((block) => "table" in block).map((block) => block.table.rows);
    const cents = (cell) => Math.round(Number(cell.replace(",", ".")) * 100);
    const total = parts.at(-1);
    assert.equal(parts.slice(0, -1).reduce((sum, row) => sum + cents(row[2]), 0), cents(total[2]));
    for (const [, percent, value] of parts) assert.equal((cents(total[2]) * parseInt(percent, 10)) / 100, cents(value));
    for (const [margin, markup, price] of markups) {
      const factor = 1 / (1 - parseInt(margin, 10) / 100);
      assert.equal(factor.toFixed(2).replace(".", ","), markup);
      assert.equal((40 * factor).toFixed(2).replace(".", ","), price);
    }
  });
});

describe("artigo de salão e barbearia", () => {
  const post = getPost("sistema-para-salao-de-beleza-e-barbearia");

  it("palavra-chave, tamanho combinado, FAQ, 3 imagens, limites ditos e a comissão do exemplo fecha", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /Sistema para salão de beleza e barbearia/);
    assert.ok(post.body.filter((block) => /salão|barbearia/.test(block.h2 ?? "")).length >= 4);
    assert.ok(SALAO_MD.length >= 7500 && SALAO_MD.length <= 9000, "tamanho " + SALAO_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    const text = textOf(post);
    for (const limit of [/não emite nota fiscal/, /não cobra sinal/, /Nada é enviado sozinho/, /produtos não entram/]) assert.match(text, limit);
    const rows = post.body.find((block) => "table" in block).table.rows;
    const number = (cell) => Number(cell.replace(".", ""));
    const total = rows.at(-1);
    let base = 0, commission = 0;
    for (const [, services, percent, value] of rows.slice(0, -1)) {
      assert.equal((number(services) * parseInt(percent, 10)) / 100, number(value));
      base += number(services);
      commission += number(value);
    }
    assert.deepEqual([base, commission], [number(total[1]), number(total[3])]);
  });
});

describe("artigo de controle financeiro de obra", () => {
  const post = getPost("controle-financeiro-de-obra-e-reforma");
  const number = (cell) => Number(cell.replace(".", "").replace(",", "."));

  it("palavra-chave, tamanho combinado, FAQ, 3 imagens e limites ditos", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /Controle financeiro de obra e reforma/);
    assert.ok(post.body.filter((block) => /obra|reforma/.test(block.h2 ?? "")).length >= 4);
    assert.ok(OBRA_MD.length >= 6000 && OBRA_MD.length <= 9000, "tamanho " + OBRA_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    const text = textOf(post);
    for (const limit of [/não monta cronograma nem faz medição/, /não substitui holerite, eSocial nem o contador/, /não emite nota fiscal/, /não sai separado por obra/, /não vira cobrança sozinho/]) assert.match(text, limit);
  });

  it("as contas do exemplo fecham: custo, imprevistos, preço com margem de 20% e as três etapas", () => {
    const [price, stages] = post.body.filter((block) => "table" in block).map((block) => block.table.rows);
    const [labor, material, freight, direct, extra, withExtra, sale, profit] = price.map((row) => number(row[1]));
    const [workers, days, daily] = price[0][0].match(/(\d+) pedreiros x (\d+) dias x (\d+)/).slice(1).map(Number);
    assert.equal(labor, workers * days * daily);
    assert.equal(labor + material + freight, direct);
    assert.equal(Math.round(direct * 0.08), extra);
    assert.equal(direct + extra, withExtra);
    assert.equal(Math.round(withExtra / 0.8), sale);
    assert.equal(sale - withExtra, profit);
    const parts = stages.slice(0, -1);
    assert.equal(parts.reduce((sum, row) => sum + parseInt(row[1], 10), 0), 100);
    for (const row of parts) assert.equal((sale * parseInt(row[1], 10)) / 100, number(row[2]));
    assert.equal(number(stages.at(-1)[2]), sale);
    assert.equal(parts.reduce((sum, row) => sum + number(row[2]), 0), sale);
  });
});

describe("artigo de cardápio online", () => {
  const post = getPost("cardapio-online-para-lanchonete-e-delivery");

  it("palavra-chave, tamanho combinado, FAQ, 3 imagens, limites ditos e a conta do pedido fecha", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /Cardápio online para lanchonete e delivery/);
    assert.ok(post.body.filter((block) => /cardápio/i.test(block.h2 ?? "")).length >= 3);
    assert.ok(CARDAPIO_MD.length >= 6000 && CARDAPIO_MD.length <= 9000, "tamanho " + CARDAPIO_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    const text = textOf(post);
    for (const limit of [/não cobra o cliente pela internet/, /Nada é enviado sozinho/, /não vira venda sozinho/, /não emite nota fiscal/, /não faz entregas/, /não confirma pagamento/]) assert.match(text, limit);
    const [items, delivery, total] = [[0, 1, 2], 4, 5];
    const rows = post.body.find((block) => "table" in block).table.rows.map((row) => Number(row[1]));
    assert.equal(rows[items[0]] + rows[items[1]] + rows[items[2]], rows[3]);
    assert.equal(rows[3] + rows[delivery], rows[total]);
    assert.equal(2 * 32, rows[0]);
    assert.equal(2 * 4, rows[1]);
  });
});

describe("artigo de estética automotiva e lava-rápido", () => {
  const post = getPost("sistema-para-estetica-automotiva-e-lava-rapido");
  const number = (cell) => Number(cell.replace(".", ""));

  it("palavra-chave, tamanho combinado, FAQ, 3 imagens, limites ditos e as contas dos exemplos fecham", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /Sistema para estética automotiva e lava-rápido/);
    assert.ok(post.body.filter((block) => /estética|lava-rápido|carro/.test(block.h2 ?? "")).length >= 3);
    assert.ok(AUTOMOTIVA_MD.length >= 6000 && AUTOMOTIVA_MD.length <= 9000, "tamanho " + AUTOMOTIVA_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    const text = textOf(post);
    for (const limit of [/não emite nota fiscal/, /não cobra sinal/, /Nada é enviado sozinho/, /não tem checklist de vistoria nem ordem de serviço/, /não aparecem na agenda nem na venda/, /produtos não entram/]) assert.match(text, limit);
    const [quote, pack] = post.body.filter((block) => "table" in block).map((block) => block.table.rows.map((row) => number(row[1])));
    assert.equal(quote[0] + quote[1] + quote[2], quote[3]);
    assert.equal(4 * 80, pack[0]);
    assert.equal(pack[0] - pack[1], pack[2]);
    assert.equal(pack[1] / 4, pack[3]);
  });
});

describe("artigo de loja de roupas", () => {
  const post = getPost("sistema-para-loja-de-roupas");
  const number = (cell) => Number(cell.replace(".", ""));

  it("palavra-chave, tamanho combinado, FAQ, 3 imagens, limites ditos e as contas dos exemplos fecham", () => {
    for (const text of [post.title, post.metaTitle, post.description]) assert.match(text, /Sistema para loja de roupas/i);
    assert.ok(post.body.filter((block) => /roupas|peça|estoque|cliente/i.test(block.h2 ?? "")).length >= 3);
    assert.ok(ROUPAS_MD.length >= 6000 && ROUPAS_MD.length <= 9000, "tamanho " + ROUPAS_MD.length);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    const text = textOf(post);
    for (const limit of [/não emite nota fiscal/, /não tem grade de tamanho e cor/, /não tem um fluxo de troca/, /Nada é enviado sozinho/, /não cobra a cliente pela internet/, /não imprime etiquetas/]) assert.match(text, limit);
    const [margin, fiado] = post.body.filter((block) => "table" in block).map((block) => block.table.rows.map((row) => number(row[1])));
    assert.equal(margin[0] - margin[1], margin[2]);
    assert.equal(margin[2] * 10, margin[3]);
    assert.equal(fiado[0] - fiado[1], fiado[2]);
  });
});

describe("imagens dos artigos", () => {
  it("todo artigo do código tem 3 imagens que existem, com texto alternativo, e usa a 2 e a 3 no texto", () => {
    for (const post of POSTS) {
      assert.equal(post.images?.length, 3, post.slug);
      for (const image of post.images) {
        assert.ok(image.alt.length >= 15, post.slug);
        assert.ok(existsSync(new URL("../../public" + image.src, import.meta.url)), image.src);
      }
      assert.deepEqual(post.body.filter((block) => "img" in block).map((block) => block.img), [2, 3], post.slug);
    }
  });
});

describe("artigos em torno de ERP para pequenas empresas", () => {
  const cluster = [
    ["erp-para-pequenas-empresas-vale-a-pena", ERP_VALE_A_PENA_MD],
    ["quanto-custa-um-erp-para-pequenas-empresas", ERP_PRECO_MD],
    ["erp-para-mei", ERP_MEI_MD],
  ];
  const linksOf = (post) => splitLinks(textOf(post)).flatMap((part) => ("href" in part ? [part.href] : []));

  it("cada um tem cerca de 5.000 caracteres, FAQ, descrição de 150 a 160 e link para o artigo principal", () => {
    for (const [slug, md] of cluster) {
      const post = getPost(slug);
      assert.ok(md.length >= 4700 && md.length <= 5800, slug + ": " + md.length);
      assert.ok(faqOf(post.body).length >= 4, slug);
      assert.ok(post.description.length >= 150 && post.description.length <= 160, `${slug}: ${post.description.length}`);
      assert.ok(linksOf(post).includes("/blog/erp-para-pequenas-empresas"), slug);
      assert.match(textOf(post), /15 dias/, slug);
      assert.match(textOf(post), /renovação automática|cobrança automática/, slug);
    }
    const pillar = getPost("erp-para-pequenas-empresas");
    assert.ok(pillar.description.length >= 150 && pillar.description.length <= 160, "descrição do principal");
    for (const [slug] of cluster) assert.ok(linksOf(pillar).includes("/blog/" + slug), "principal → " + slug);
  });

  it("a conta do artigo de preço fecha com a tabela dos planos", () => {
    const text = textOf(getPost("quanto-custa-um-erp-para-pequenas-empresas"));
    const price = (plan) => Number(ERP_PRECO_MD.match(new RegExp(`\\| ${plan} \\| \\d+ dias \\| R\\$\\s(\\d+),00`))[1]);
    assert.equal(price("Trimestral") / 3, 80);
    assert.equal(Math.round((price("Anual") * 31) / 365), 76);
    assert.ok(text.includes("por 80 reais") && text.includes("por cerca de 76"));
  });
});

describe("artigos de reforma tributária e dores do MEI", () => {
  it("cerca de 8.000 caracteres, descrição de 150 a 160, FAQ, palavra-chave e limites ditos", () => {
    for (const [slug, md, keyword] of [
      ["reforma-tributaria-mei-e-pequenas-empresas", REFORMA_MD, /reforma tributária/i],
      ["dores-do-mei-e-como-resolver", DORES_MEI_MD, /dores do MEI/i],
    ]) {
      const post = getPost(slug);
      assert.ok(md.length >= 8000 && md.length <= 9500, slug + ": " + md.length);
      assert.ok(post.description.length >= 150 && post.description.length <= 160, `${slug}: ${post.description.length}`);
      assert.ok(faqOf(post.body).length >= 4, slug);
      for (const text of [post.title, post.description]) assert.match(text, keyword);
      assert.ok(post.body.filter((block) => keyword.test(block.h2 ?? "")).length >= 3, slug + ": subtítulos");
      assert.match(textOf(post), /não emite nota fiscal/);
      assert.match(textOf(post), /não substitui o contador/);
    }
  });

  it("as contas do artigo das dores fecham", () => {
    const rows = getPost("dores-do-mei-e-como-resolver").body.find((block) => "table" in block).table.rows;
    const [sales, goods, expenses, draw, left] = rows.map((row) => Number(row[1].replace(".", "")));
    assert.equal(sales - goods - expenses - draw, left);
  });
});

describe("datas dos artigos", () => {
  it("nenhum artigo do código tem data depois do próximo que o lista (mais novo primeiro)", () => {
    const dates = POSTS.map((post) => post.publishedAt);
    assert.deepEqual(dates, [...dates].sort().reverse());
  });
});

describe("artigo de fluxo de caixa", () => {
  const post = getPost("como-fazer-fluxo-de-caixa-em-7-passos");

  it("tamanho combinado, 7 passos, FAQ, 3 imagens e a conta do exemplo fecha", () => {
    assert.ok(FLUXO_CAIXA_MD.length >= 6000 && FLUXO_CAIXA_MD.length <= 9000, "tamanho " + FLUXO_CAIXA_MD.length);
    assert.equal(FLUXO_CAIXA_MD.match(/^### Passo \d:/gm).length, 7);
    assert.ok(faqOf(post.body).length >= 3);
    assert.equal(post.images.length, 3);
    for (const image of post.images) assert.ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)) && image.alt);
    // saldo inicial + entradas - saídas = saldo final, e cada semana começa onde a anterior terminou
    const weeks = post.body.find((block) => "table" in block).table.rows.map((row) => row.slice(1).map((cell) => Number(cell.replace(".", ""))));
    weeks.forEach(([start, income, expense, end], index) => {
      assert.equal(start + income - expense, end);
      if (index > 0) assert.equal(start, weeks[index - 1][3]);
    });
  });
});

describe("artigo de lembrete e confirmação", () => {
  const post = getPost("mensagem-de-lembrete-e-confirmacao-de-horario");

  it("tem de 6.000 a 9.000 letras, resumo, FAQ, tabela, modelos para copiar e 3 imagens que existem com texto alternativo", () => {
    assert.ok(post);
    assert.ok(LEMBRETE_MD.length >= 6000 && LEMBRETE_MD.length <= 9000, "tamanho " + LEMBRETE_MD.length);
    assert.ok(post.highlights.length >= 3);
    assert.ok(faqOf(post.body).length >= 3);
    assert.ok(post.body.some((b) => "table" in b));
    assert.ok(post.body.filter((b) => "quote" in b).length >= 6);
    assert.equal(post.images.length, 3);
    for (const image of post.images) {
      assert.ok(image.alt.length >= 15);
      assert.ok(existsSync(new URL("../../public" + image.src, import.meta.url)), image.src);
    }
    assert.deepEqual(post.body.filter((b) => "img" in b).map((b) => b.img), [2, 3]);
    assert.ok(readingMinutes(post.body) >= 3);
  });

  it("não promete envio automático nem integração", () => {
    const text = bodyText(post.body);
    assert.match(text, /Nada é enviado sozinho/);
    assert.match(text, /Não\. O Prime Ges abre o WhatsApp/);
    assert.doesNotMatch(text, /envia (as mensagens )?automaticamente|disparo automático|WhatsApp Business API|integra[çc][ãa]o oficial/i);
  });
});

describe("formulário do painel", () => {
  const ok = {
    slug: "meu-artigo-novo", category: "caixa", title: "Um título com mais de dez letras", metaTitle: "Título da aba",
    summary: "Resumo do card com mais de vinte letras.", description: "d".repeat(100), highlights: "- um\n- dois", bodyMd: "t".repeat(300), status: "published",
  };

  it("aceita um artigo completo e transforma o resumo rápido em lista", () => {
    const r = parsePostFields(ok);
    assert.ok("data" in r, JSON.stringify(r));
    assert.deepEqual(r.data.highlights, ["um", "dois"]);
  });

  it("recusa endereço reservado, repetido do código, categoria fora da lista, tamanhos e imagem fora de 1 a 3", () => {
    for (const bad of [{ slug: "img" }, { slug: "previa" }, { slug: "Com Espaço" }, { category: "outra" }, { title: "curto" }, { description: "curta" }, { bodyMd: "curto" }, { bodyMd: "t".repeat(300) + "\n![x](img:4)" }, { status: "x" }]) {
      assert.ok("error" in parsePostFields({ ...ok, ...bad }), JSON.stringify(bad));
    }
    assert.ok("error" in parsePostFields({ ...ok, slug: POSTS[0].slug }, { staticSlugs: POSTS.map((p) => p.slug) }));
  });

  it("detecta a imagem pelos primeiros bytes e não pelo nome", () => {
    assert.equal(detectImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0])), "image/png");
    assert.equal(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectImageType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "image/webp");
    assert.equal(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
    assert.equal(MAX_IMAGE_BYTES, 1_000_000);
  });
});

describe("painel e banco do blog", () => {
  it("o menu do painel tem Blog, a migração tem a volta e só o banco (funções) mexe nas tabelas", () => {
    assert.match(read("src/components/admin/admin-nav-items.ts"), /label: "Blog", href: "\/admin\/blog"/);
    const up = read("supabase/migrations/20261218000000_blog_posts.sql");
    assert.ok(existsSync(new URL("../../supabase/rollback/20261218000000_blog_posts.down.sql", import.meta.url)));
    assert.match(up, /alter table public\.blog_posts enable row level security/);
    assert.match(up, /revoke all on public\.blog_posts, public\.blog_post_images from public, anon, authenticated/);
    for (const fn of up.match(/create function public\.admin_\w+/g)) assert.ok(up.includes(fn), fn);
    assert.equal((up.match(/is_platform_admin\(\)/g) ?? []).length, 7, "toda função admin_ confere o administrador");
    assert.doesNotMatch(up, /grant execute on function[^;]*admin_[^;]*to[^;]*anon/);
  });

  it("a ação de salvar exige administrador e a pré-visualização não é indexada", () => {
    assert.match(read("src/lib/admin/blog-actions.ts"), /await requirePlatformAdmin\(\)/);
    const preview = read("src/app/(public)/blog/previa/[id]/page.tsx");
    assert.match(preview, /await requirePlatformAdmin\(\)/);
    assert.match(preview, /index: false/);
  });
});
