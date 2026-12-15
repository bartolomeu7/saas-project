import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BLOG_CATEGORIES, POSTS, getPost, latestPosts, splitLinks } from "../../src/content/blog.ts";

/** Blog: cada artigo precisa ser único, honesto e ligado ao resto do site. */
const read = (file) => readFileSync(new URL("../../" + file, import.meta.url), "utf8");
const everyPage = ["/", "/recursos", "/produto", "/para-quem-e", "/precos", "/duvidas", "/blog", "/termos-de-uso", "/politica-de-privacidade", "/politica-de-reembolso", "/direitos-do-titular"];
const textOf = (post) => post.body.flatMap((block) => ("h2" in block ? [block.h2] : "p" in block ? [block.p] : block.ul)).join(" ");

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
        assert.ok(everyPage.includes(path), `${p.slug}: link ${part.href}`);
        if (anchor) assert.ok(read("src/config/marketing.ts").includes(`id: "${anchor}"`), `${p.slug}: âncora #${anchor}`);
      }
      assert.ok(splitLinks(textOf(p)).some((part) => "href" in part), p.slug + ": pelo menos um link interno");
    }
  });

  it("não promete o que o produto não faz: sem preço escrito, superlativo ou nota fiscal afirmada", () => {
    for (const p of POSTS) {
      const all = JSON.stringify(p);
      assert.doesNotMatch(all, /R\$\s*\d/, p.slug);
      assert.doesNotMatch(all, /o melhor|número 1|l[íi]der|garantid|mais barato|depoimento|integra[çc][ãa]o com|integrado (a|com)|aumente (o )?(seu )?(faturamento|lucro)/i, p.slug);
      for (const sentence of all.split(/(?<=[.!?])\s+/).filter((s) => /nota fiscal|cupom fiscal/i.test(s))) assert.match(sentence, /não (emite|substitui)/i, sentence.slice(0, 100));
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
    assert.match(read("src/app/(public)/page.tsx"), /latestPosts\(3\)/);
  });

  it("menu, rodapé e sitemap apontam para /blog", () => {
    assert.match(read("src/config/marketing.ts"), /label: "Conteúdo", href: "\/blog"/);
    assert.match(read("src/components/marketing/site-footer.tsx"), /label: "Conteúdo", href: "\/blog"/);
    assert.match(read("src/app/sitemap.ts"), /POSTS\.map/);
  });
});
