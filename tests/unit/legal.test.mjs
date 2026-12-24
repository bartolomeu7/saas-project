import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { termsOfUse } from "../../src/content/legal/terms-of-use.ts";
import { privacyPolicy } from "../../src/content/legal/privacy-policy.ts";
import { canonicalLegalContent, hashLegalDocument } from "../../src/lib/legal/hash.ts";
import {
  SIGNUP_INTENT_TTL_SECONDS,
  createSignupIntent,
  intentMatchesNewUser,
  verifySignupIntent,
} from "../../src/lib/legal/signup-intent.ts";
import { safeAfterConsentPath } from "../../src/lib/legal/safe-path.ts";

const DOCS = [termsOfUse, privacyPolicy];
const SECRET = "sk_test_unit_secret";
const VERSIONS = { terms: "1.0.0-rc.2", privacy: "1.0.0-rc.2" };
const MIGRATION = ["20261010000000_legal_consent.sql", "20261010000100_legal_rc2.sql", "20261021100000_legal_rc3.sql", "20261125200000_legal_rc4.sql", "20261202140000_legal_rc5.sql", "20261203020000_legal_rc6.sql", "20261219010000_legal_rc7.sql", "20261230010000_legal_rc8.sql"]
  .map((name) => readFileSync(new URL("../../supabase/migrations/" + name, import.meta.url), "utf8"))
  .join("\n");

function markersOf(doc) {
  const text = doc.sections.flatMap((s) => [...s.paragraphs, ...(s.items ?? [])]).join("\n");
  return text.match(/\[[^\]]*\]/g) ?? [];
}

describe("conteúdo dos documentos legais", () => {
  it("tem tipo, versão, vigência e seções únicas e não vazias", () => {
    for (const doc of DOCS) {
      assert.match(doc.version, /^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/);
      assert.match(doc.effectiveAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(doc.sections.length >= 10, doc.type + " tem seções suficientes");
      const ids = doc.sections.map((s) => s.id);
      assert.equal(new Set(ids).size, ids.length, "ids de seção únicos em " + doc.type);
      for (const section of doc.sections) {
        assert.ok(section.title.trim().length > 0 && section.paragraphs.length > 0, section.id);
      }
    }
    assert.equal(termsOfUse.type, "TERMS_OF_USE");
    assert.equal(privacyPolicy.type, "PRIVACY_POLICY");
  });

  it("só usa marcadores controlados entre colchetes (nada solto ou inventado)", () => {
    const allowed = /^\[(BLOCKED — DADO EMPRESARIAL NECESSÁRIO|VALIDAÇÃO JURÍDICA NECESSÁRIA)\]$/;
    for (const doc of DOCS) {
      for (const marker of markersOf(doc)) assert.match(marker, allowed, marker);
    }
  });

  it("não afirma conformidade absoluta com a LGPD", () => {
    for (const doc of DOCS) {
      const text = JSON.stringify(doc.sections).toLowerCase();
      assert.ok(!text.includes("100% em conformidade"), doc.type);
      assert.ok(!text.includes("totalmente em conformidade"), doc.type);
    }
  });

  it("identifica a operação (Nexora Group) e o canal, sem marcador pendente, sem CPF e sem CNPJ inventado", () => {
    for (const doc of DOCS) {
      assert.deepEqual(markersOf(doc), [], doc.type);
      const text = JSON.stringify(doc.sections);
      assert.ok(text.includes("operado pela Nexora Group"), doc.type);
      assert.ok(text.includes("ainda não tem CNPJ"), doc.type);
      // nenhum documento de pessoa física é publicado
      assert.doesNotMatch(text, /\d{3}\.\d{3}\.\d{3}-\d{2}|\bCPF:\s*\d/, doc.type);
      assert.doesNotMatch(text, /pessoa física, que opera/i, doc.type);
    }
    assert.ok(!/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(JSON.stringify(DOCS)), "nenhum CNPJ no texto");
  });

  it("os Termos protegem as partes nos pontos que o produto exige, sem afastar o consumidor", () => {
    const ids = new Set(termsOfUse.sections.map((section) => section.id));
    for (const id of ["responsabilidades-empresa", "recursos-especificos", "dados-empresa", "mudancas-servico", "responsabilidade", "indenizacao", "comunicacoes-eletronicas", "disposicoes-gerais"]) {
      assert.ok(ids.has(id), id);
    }
    const text = JSON.stringify(termsOfUse.sections);
    for (const term of ["Lei nº 5.768/1971", "estimativas para controle interno", "vitalício", "pessoa jurídica que vier a ser constituída", "Código de Defesa do Consumidor", "art. 101, I", "Preciso de ajuda com esta ordem"]) {
      assert.ok(text.includes(term), term);
    }
    assert.doesNotMatch(text, /Depois do encerramento da conta, você pode pedir uma cópia/);
    assert.doesNotMatch(text, /não nos responsabilizamos por (nada|quaisquer)|em hipótese alguma|renuncia a qualquer direito/i);
  });

  it("a Política diz a origem dos dados, o que é obrigatório, quem vê e quais cookies existem", () => {
    const ids = new Set(privacyPolicy.sections.map((section) => section.id));
    for (const id of ["origem", "acesso-interno"]) assert.ok(ids.has(id), id);
    const text = JSON.stringify(privacyPolicy.sections);
    for (const term of ["Obrigatórios para ter conta", "ordem legal", "tema claro ou escuro", "1 hora"]) assert.ok(text.includes(term), term);
  });

  it("o contrato aparece antes do pagamento e o aviso de sorteio aparece na ferramenta", () => {
    const checkout = readFileSync(new URL("../../src/app/(app)/app/assinatura/checkout/[planId]/page.tsx", import.meta.url), "utf8");
    assert.match(checkout, /href="\/termos-de-uso"[\s\S]*href="\/politica-de-reembolso"/);
    assert.match(readFileSync(new URL("../../src/components/app/raffle-form.tsx", import.meta.url), "utf8"), /5\.768\/1971/);
  });

  it("a política descreve os prestadores e os dados que o sistema usa hoje (sem os antigos)", () => {
    const text = JSON.stringify(privacyPolicy.sections);
    for (const term of ["Clerk", "Cloudflare", "MisticPay", "SyncPay", "GGPix", "Catálogo online", "Web Analytics", "Assistente de agenda", "módulos Equipe e RH", "90 dias", "no Brasil"]) {
      assert.ok(text.includes(term), term);
    }
    for (const old of ["Supabase", "Vercel", "EvoPay"]) assert.ok(!JSON.stringify(DOCS).includes(old), old);
    assert.ok(termsOfUse.sections.some((section) => section.id === "dados-empresa"), "cláusulas de operador");
  });

  it("(opcional, pré-Production) LEGAL_REQUIRE_PUBLISHABLE=1 exige zero marcadores pendentes", (t) => {
    if (process.env.LEGAL_REQUIRE_PUBLISHABLE !== "1") {
      t.skip("rode com LEGAL_REQUIRE_PUBLISHABLE=1 antes de promover para Production");
      return;
    }
    for (const doc of DOCS) assert.deepEqual(markersOf(doc), [], doc.type + " ainda tem pendências");
  });
});

describe("hash dos documentos (integridade do texto publicado)", () => {
  it("é SHA-256 hexadecimal e determinístico", () => {
    for (const doc of DOCS) {
      const h = hashLegalDocument(doc);
      assert.match(h, /^[0-9a-f]{64}$/);
      assert.equal(h, hashLegalDocument(structuredClone(doc)));
    }
    assert.notEqual(hashLegalDocument(termsOfUse), hashLegalDocument(privacyPolicy));
  });

  it("qualquer mudança no texto, versão ou vigência muda o hash", () => {
    const base = hashLegalDocument(termsOfUse);
    const edited = structuredClone(termsOfUse);
    edited.sections[0].paragraphs[0] += " ";
    assert.notEqual(hashLegalDocument(edited), base);
    assert.notEqual(hashLegalDocument({ ...termsOfUse, version: "1.0.1" }), base);
    assert.notEqual(hashLegalDocument({ ...termsOfUse, effectiveAt: "2026-10-09" }), base);
  });

  it("o resumo da página NÃO faz parte do hash (só o texto publicado)", () => {
    assert.equal(hashLegalDocument({ ...termsOfUse, summary: "outro resumo" }), hashLegalDocument(termsOfUse));
    assert.ok(!canonicalLegalContent(termsOfUse).includes(termsOfUse.summary));
  });

  it("T12: o hash registrado na migration é exatamente o do texto do repositório", () => {
    for (const doc of DOCS) {
      const row = new RegExp(`\\('${doc.type}', '${doc.version.replace(/\./g, "\\.")}', '[^']+', '([0-9a-f]{64})', 'published'\\)`);
      const match = MIGRATION.match(row);
      if (!match && markersOf(doc).length > 0) continue; // rascunho com pendências: ainda não registrado (de propósito)
      assert.ok(match, "linha de seed de " + doc.type + " " + doc.version + " na migration (texto sem pendências deve estar registrado)");
      assert.equal(match[1], hashLegalDocument(doc), "hash de " + doc.type + " diverge do texto: publique nova versão");
    }
  });
});

describe("páginas derivadas (reembolso e direitos do titular)", () => {
  const source = readFileSync(new URL("../../src/lib/legal/documents.ts", import.meta.url), "utf8");
  const idsOf = (name) => {
    const m = source.match(new RegExp(name + "\\s*=\\s*\\[([^\\]]+)\\]"));
    assert.ok(m, name);
    return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  };

  it("todas as seções usadas existem no documento de origem", () => {
    const terms = new Set(termsOfUse.sections.map((x) => x.id));
    const privacy = new Set(privacyPolicy.sections.map((x) => x.id));
    for (const id of idsOf("REFUND_POLICY_SECTION_IDS")) assert.ok(terms.has(id), "termos: " + id);
    for (const id of idsOf("DATA_RIGHTS_SECTION_IDS")) assert.ok(privacy.has(id), "privacidade: " + id);
  });

  it("a política de reembolso garante os 7 dias do art. 49 do CDC e o reembolso integral", () => {
    const text = JSON.stringify(termsOfUse.sections.find((x) => x.id === "arrependimento"));
    assert.ok(text.includes("7 (sete) dias") && text.includes("art. 49") && text.includes("100%"));
  });

  it("os direitos do titular cobrem o art. 18 e o prazo de 15 dias do art. 19", () => {
    const text = JSON.stringify(privacyPolicy.sections.filter((x) => x.id.startsWith("direitos")));
    for (const term of ["portabilidade", "eliminação", "revogação", "15 dias", "ANPD", "art. 18", "art. 19"]) {
      assert.ok(text.toLowerCase().includes(term.toLowerCase()), term);
    }
  });
});

describe("intenção de aceite do cadastro (cookie assinado)", () => {
  const now = 1_800_000_000_000;

  it("ida e volta: o servidor reconhece o token que ele mesmo emitiu", () => {
    const token = createSignupIntent(SECRET, VERSIONS, now);
    const intent = verifySignupIntent(SECRET, token, now + 1000);
    assert.deepEqual(intent, { terms: VERSIONS.terms, privacy: VERSIONS.privacy, issuedAt: now });
  });

  it("o token nunca contém o segredo", () => {
    assert.ok(!createSignupIntent(SECRET, VERSIONS, now).includes(SECRET));
  });

  it("recusa assinatura errada, segredo errado, corpo adulterado e lixo", () => {
    const token = createSignupIntent(SECRET, VERSIONS, now);
    assert.equal(verifySignupIntent("outro-segredo", token, now), null);
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ t: "9.9.9", p: VERSIONS.privacy, i: now, n: "x" })).toString("base64url");
    assert.equal(verifySignupIntent(SECRET, forged + "." + sig, now), null);
    // A cauda adulterada precisa DIFERIR da original: com "AA" fixo, 1 em cada ~1000 assinaturas sorteadas já terminava
    // em "AA", o token continuava válido e o teste falhava sem motivo (flaky).
    const tamperedTail = sig.endsWith("AA") ? "BB" : "AA";
    assert.equal(verifySignupIntent(SECRET, body + "." + sig.slice(0, -2) + tamperedTail, now), null);
    for (const junk of ["", "a.b.c", "abc", null, undefined, "." , "x."]) {
      assert.equal(verifySignupIntent(SECRET, junk, now), null, String(junk));
    }
    assert.equal(verifySignupIntent("", token, now), null);
  });

  it("recusa token expirado e token datado do futuro", () => {
    const token = createSignupIntent(SECRET, VERSIONS, now);
    const ttl = SIGNUP_INTENT_TTL_SECONDS * 1000;
    assert.ok(verifySignupIntent(SECRET, token, now + ttl));
    assert.equal(verifySignupIntent(SECRET, token, now + ttl + 1), null);
    assert.equal(verifySignupIntent(SECRET, token, now - 1), null);
  });

  it("tokens emitidos no mesmo instante são distintos (nonce)", () => {
    assert.notEqual(createSignupIntent(SECRET, VERSIONS, now), createSignupIntent(SECRET, VERSIONS, now));
  });

  it("só serve a usuário NOVO: criado depois da emissão e dentro da janela", () => {
    const intent = { ...VERSIONS, issuedAt: now };
    const ttl = SIGNUP_INTENT_TTL_SECONDS * 1000;
    assert.equal(intentMatchesNewUser(intent, now + 5_000, now + 10_000), true);
    assert.equal(intentMatchesNewUser(intent, now - 1, now + 10_000), false, "usuário antigo (criado antes) não qualifica");
    assert.equal(intentMatchesNewUser(intent, now + ttl + 1, now + ttl + 2), false);
    assert.equal(intentMatchesNewUser(intent, now + 5_000, now + ttl + 1), false, "token vencido");
  });
});

describe("destino depois do aceite (sem open redirect)", () => {
  it("aceita só caminhos internos da área autenticada", () => {
    assert.equal(safeAfterConsentPath("/app"), "/app");
    assert.equal(safeAfterConsentPath("/app/clientes?x=1"), "/app/clientes?x=1");
    assert.equal(safeAfterConsentPath("/onboarding"), "/onboarding");
  });

  it("qualquer outra coisa cai em /app", () => {
    for (const bad of [null, undefined, "", "https://evil.test", "//evil.test", "/\\evil", "/admin", "/login", "javascript:alert(1)", "app", "/app:x"]) {
      assert.equal(safeAfterConsentPath(bad), "/app", String(bad));
    }
  });
});
