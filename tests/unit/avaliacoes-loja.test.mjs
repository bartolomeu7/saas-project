import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { barPercent, formatAverage, reviewDay, reviewsCount } from "../../src/lib/catalog/reviews.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261231000000_catalog_reviews_shop.sql");
const down = read("supabase/rollback/20261231000000_catalog_reviews_shop.down.sql");

describe("Avaliações na loja: textos", () => {
  it("a média usa vírgula e uma casa", () => {
    assert.equal(formatAverage(4.8), "4,8");
    assert.equal(formatAverage(5), "5,0");
    assert.equal(formatAverage(3.66), "3,7");
  });

  it("singular e plural", () => {
    assert.equal(reviewsCount(1), "1 avaliação");
    assert.equal(reviewsCount(126), "126 avaliações");
  });

  it("o dia vem de AAAA-MM-DD para DD/MM/AAAA, sem mexer no fuso", () => {
    assert.equal(reviewDay("2026-12-24"), "24/12/2026");
    assert.equal(reviewDay("2026-01-05"), "05/01/2026");
  });

  it("a barra é a parte do total em %, e sem avaliação não divide por zero", () => {
    assert.equal(barPercent(98, 126), 78);
    assert.equal(barPercent(0, 126), 0);
    assert.equal(barPercent(126, 126), 100);
    assert.equal(barPercent(0, 0), 0);
  });
});

describe("Avaliações na loja: ligações do código", () => {
  const page = read("src/app/(public)/loja/[slug]/page.tsx");
  const section = read("src/components/catalog/reviews-section.tsx");
  const types = read("src/lib/catalog/public.ts");

  it("a nota e a seção só aparecem quando a vitrine traz avaliações aprovadas", () => {
    assert.match(page, /info\.reviews \? <RatingPill reviews=\{info\.reviews\} \/> : null/);
    assert.match(page, /info\.reviews \? <ReviewsSection reviews=\{info\.reviews\} \/> : null/);
    assert.match(types, /reviews: ShopReviews \| null/);
  });

  it("a nota leva à seção; a seção tem título, âncora, selo, resposta e a frase de transparência", () => {
    assert.match(section, /href="#avaliacoes"/);
    assert.match(section, /id="avaliacoes"/);
    assert.match(section, /aria-labelledby="avaliacoes-titulo"/);
    assert.match(section, /Pedido verificado/);
    assert.match(section, /Resposta da loja/);
    assert.match(section, /A loja confere antes de publicar/);
    assert.match(section, /Mostrando as \{list\.length\} mais recentes de \{count\}/);
  });

  it("as estrelas dizem a nota em texto e as barras são só enfeite", () => {
    assert.match(section, /role="img" aria-label=\{`\$\{value\} de 5 estrelas`\}/);
    assert.match(section, /aria-hidden="true" className="h-2/);
  });

  it("nada de HTML solto: comentário e resposta saem como texto", () => {
    assert.equal(section.includes("dangerouslySetInnerHTML"), false);
  });
});

describe("Avaliações na loja: migration e volta", () => {
  it("só troca a função da vitrine: nada de tabela, coluna nem privilégio novo", () => {
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.public_catalog_info\(p_slug text\)/);
    assert.equal(/create table|alter table|grant |revoke /i.test(sql.replace(/--[^\n]*/g, "")), false);
  });

  it("só aprovadas, no máximo 20, e nunca pedido, telefone, código, conexão nem quem moderou", () => {
    assert.match(sql, /x\.status = 'approved'/);
    assert.match(sql, /q\.status = 'approved'/);
    assert.match(sql, /limit 20/);
    for (const secret of ["review_token", "customer_phone", "ip_hash", "order_id", "moderated_by", "consent_at"]) {
      assert.equal(sql.replace(/--[^\n]*/g, "").includes(secret), false, secret);
    }
  });

  it("a volta devolve a vitrine da fase 2B, sem a chave reviews", () => {
    assert.match(down, /CREATE OR REPLACE FUNCTION public\.public_catalog_info\(p_slug text\)/);
    assert.equal(down.includes("'reviews'"), false);
    assert.match(down, /'addons'/);
  });
});
