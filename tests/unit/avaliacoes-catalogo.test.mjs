import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { notifyLink, hasNotify } from "../../src/lib/catalog/order.ts";
import { REVIEW_COMMENT_MAX, REVIEW_ERRORS, REVIEW_REPLY_MAX, REVIEW_STATUS, reviewError, reviewUrl, starsText } from "../../src/lib/catalog/reviews.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261230000000_catalog_reviews.sql");
const down = read("supabase/rollback/20261230000000_catalog_reviews.down.sql");
const TOKEN = "11111111-2222-4333-8444-555555555555";
const decode = (link) => decodeURIComponent(link.split("?text=")[1]);

describe("Avaliações do catálogo: textos e link", () => {
  it("o link leva o código secreto do pedido na página da própria loja", () => {
    assert.equal(reviewUrl("https://primeges.com.br", "minha-loja", TOKEN), `https://primeges.com.br/loja/minha-loja/avaliar/${TOKEN}`);
  });

  it("o aviso de 'Concluído' leva o link de avaliação; sem link, fica como era", () => {
    const url = reviewUrl("https://primeges.com.br", "minha-loja", TOKEN);
    const comLink = decode(notifyLink("concluido", 7, "5511999998888", url));
    assert.ok(comLink.includes("Seu pedido #7 foi concluído") && comLink.includes(url));
    assert.equal(decode(notifyLink("concluido", 7, "5511999998888")).includes("http"), false);
  });

  it("só o aviso de 'Concluído' leva o link (as outras etapas nunca)", () => {
    for (const status of ["em_producao", "pronto", "saiu_entrega"]) assert.equal(decode(notifyLink(status, 7, "5511999998888", "https://x.test/avaliar")).includes("avaliar"), false, status);
    for (const status of ["novo", "visto"]) assert.equal(hasNotify(status) || notifyLink(status, 7, "5511999998888", "https://x.test") !== null, false, status);
  });

  it("limites iguais aos do banco", () => {
    assert.equal(REVIEW_COMMENT_MAX, 300);
    assert.equal(REVIEW_REPLY_MAX, 300);
    assert.match(sql, /char_length\(comment\) between 1 and 300/);
    assert.match(sql, /char_length\(reply\) between 1 and 300/);
  });

  it("cada código que o banco devolve tem mensagem; código estranho cai na mensagem geral", () => {
    for (const code of ["not_found", "already", "not_ready", "invalid", "consent", "rate_limit"]) {
      assert.ok(REVIEW_ERRORS[code], code);
      assert.ok(sql.includes(`'${code}'`), `o banco devolve ${code}`);
    }
    assert.ok(reviewError("qualquer-outro").length > 10);
    assert.equal(reviewError(undefined), reviewError("error"));
  });

  it("situações e texto das estrelas", () => {
    assert.deepEqual(Object.keys(REVIEW_STATUS), ["pending", "approved", "hidden"]);
    assert.equal(starsText(1), "1 estrela");
    assert.equal(starsText(4), "4 estrelas");
  });
});

describe("Avaliações do catálogo: ligações do código", () => {
  const action = read("src/lib/catalog/review-actions.ts");
  const staff = read("src/lib/catalog/staff-actions.ts");
  const page = read("src/app/(public)/loja/[slug]/avaliar/[token]/page.tsx");
  const orders = read("src/app/(app)/app/pedidos/page.tsx");
  const queries = read("src/lib/catalog/queries.ts");
  const form = read("src/components/catalog/review-form.tsx");
  const panel = read("src/components/catalog/reviews-panel.tsx");

  it("a ação pública confere isca, tempo, endereço, código, nota, tamanho e aceite antes de chamar o banco", () => {
    const rpc = action.indexOf("rpc(");
    for (const guard of ['formData.get("website")', "MAX_FILL_MS", "MIN_FILL_MS", "isCatalogSlug(slug)", "isUuid(token)", "stars < 1 || stars > 5", "REVIEW_COMMENT_MAX", '"consent"']) {
      const at = action.indexOf(guard);
      assert.ok(at > -1 && at < rpc, guard);
    }
    assert.match(action, /p_ip_hash: await connectionHash\(\)/);
    assert.match(action, /createAdminClient\(\)\.rpc\("public_catalog_review_submit"/);
  });

  it("a página de avaliar não indexa, não manda referência, não guarda cache e dá 404 igual para qualquer erro", () => {
    assert.match(page, /robots: \{ index: false, follow: false \}/);
    assert.match(page, /referrer: "no-referrer"/);
    assert.match(page, /dynamic = "force-dynamic"/);
    assert.match(page, /isUuid\(token\)/);
    assert.match(page, /if \(!info\) notFound\(\)/);
  });

  it("o formulário tem nota em grupo de opções, aviso de dados pessoais, aceite obrigatório e campo-isca", () => {
    assert.match(form, /type="radio" name="stars"/);
    assert.match(form, /<fieldset/);
    assert.match(form, /Não escreva telefone, endereço/);
    assert.match(form, /name="consent" required/);
    assert.match(form, /name="website" tabIndex=\{-1\}/);
    assert.match(form, /name="openedAt"/);
  });

  it("o painel: só dono e administrador moderam; as 3 situações e o número do pedido aparecem", () => {
    assert.match(orders, /canModerate=\{canEditCompany\(role\)\}/);
    assert.match(panel, /canModerate \? <ReviewModeration/);
    assert.match(queries, /catalog_orders\(number\)/);
    assert.match(queries, /\.eq\("company_id", companyId\)/);
  });

  it("o painel leva o código ao aviso de 'Concluído' só com a loja configurada", () => {
    assert.match(queries, /status,seen_at,created_at,review_token,catalog_order_items\(/);
    assert.match(orders, /slug \? reviewUrl\(siteConfig\.url, slug, order\.review_token\) : undefined/);
  });

  it("a moderação confere o código da avaliação, a situação e o tamanho, e chama o banco com a sessão de quem está logado", () => {
    const at = staff.indexOf("moderateReviewAction");
    const body = staff.slice(at);
    assert.match(body, /!isUuid\(reviewId\)/);
    assert.match(body, /status !== "approved" && status !== "hidden"/);
    assert.match(body, /REVIEW_REPLY_MAX/);
    assert.match(body, /createSessionClient\(\)/);
    assert.match(body, /rpc\("moderate_catalog_review"/);
    assert.equal(body.includes("createAdminClient"), false);
  });
});

describe("Avaliações do catálogo: migration e volta", () => {
  it("só o servidor executa as funções públicas; só logado modera; sem escrita direta na tabela", () => {
    assert.match(sql, /revoke all on function public\.public_catalog_review_info\(text, uuid\) from public, anon, authenticated/);
    assert.match(sql, /revoke all on function public\.public_catalog_review_submit\(text, uuid, integer, text, boolean, text\) from public, anon, authenticated/);
    assert.match(sql, /grant execute on function public\.moderate_catalog_review\(uuid, text, text\) to authenticated, service_role/);
    assert.match(sql, /grant select on public\.catalog_reviews to authenticated/);
    assert.equal(/grant (insert|update|delete)[^;]*catalog_reviews/i.test(sql), false);
    assert.match(sql, /alter table public\.catalog_reviews enable row level security/);
  });

  it("todas as funções fixam o caminho de busca e as que entram pelo visitante rodam como o dono do banco", () => {
    assert.equal((sql.match(/set search_path to ''/g) ?? []).length, 4);
    assert.equal((sql.match(/security definer/g) ?? []).length, 3);
  });

  it("uma avaliação por pedido, a empresa some junto, e o pedido só é avaliável depois de concluído", () => {
    assert.match(sql, /order_id uuid not null unique references public\.catalog_orders\(id\) on delete cascade/);
    assert.match(sql, /company_id uuid not null references public\.companies\(id\) on delete cascade/);
    assert.match(sql, /v_order\.status <> 'concluido'/);
  });

  it("a volta apaga só o que a migration criou", () => {
    for (const piece of ["drop function public.moderate_catalog_review", "drop function public.public_catalog_review_submit", "drop function public.public_catalog_review_info", "drop function public.catalog_review_author", "drop table public.catalog_reviews", "alter table public.catalog_orders drop column review_token"]) {
      assert.ok(down.includes(piece), piece);
    }
    assert.equal(/drop table public\.catalog_orders/.test(down), false);
  });
});
