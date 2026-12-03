import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { DEFAULT_QUESTIONS, answersFromForm, cleanQuestions, isMinor } from "../../src/lib/anamnesis/model.ts";
import { privacyPolicy } from "../../src/content/legal/privacy-policy.ts";
import { termsOfUse } from "../../src/content/legal/terms-of-use.ts";

const src = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("anamnese — contas", () => {
  it("menor de 18: no dia do aniversário já não é", () => {
    assert.equal(isMinor("2008-12-02", "2026-12-02"), false);
    assert.equal(isMinor("2008-12-03", "2026-12-02"), true);
    assert.equal(isMinor(null, "2026-12-02"), false);
  });

  it("respostas seguem a ordem das perguntas e descartam valor fora das opções", () => {
    const questions = [{ label: "Alergia?", type: "yes_no" }, { label: "Pele", type: "choice", options: ["Seca", "Oleosa"] }, { label: "Obs", type: "text" }];
    const form = { q0: "Talvez", q1: "Oleosa", q2: "  nada  " };
    assert.deepEqual(answersFromForm(questions, (n) => form[n] ?? ""), [
      { label: "Alergia?", value: "" },
      { label: "Pele", value: "Oleosa" },
      { label: "Obs", value: "nada" },
    ]);
  });

  it("editor: ignora linha vazia, exige opções na escolha e ao menos uma pergunta", () => {
    assert.deepEqual(cleanQuestions([{ label: " Gestante? ", type: "yes_no", options: "x" }, { label: "", type: "text", options: "" }]), {
      questions: [{ label: "Gestante?", type: "yes_no" }],
    });
    assert.deepEqual(cleanQuestions([{ label: "Pele", type: "choice", options: "Seca, Oleosa," }]), { questions: [{ label: "Pele", type: "choice", options: ["Seca", "Oleosa"] }] });
    assert.ok("error" in cleanQuestions([{ label: "Pele", type: "choice", options: "Seca" }]));
    assert.ok("error" in cleanQuestions([{ label: "  ", type: "text", options: "" }]));
    assert.ok(DEFAULT_QUESTIONS.length >= 1 && DEFAULT_QUESTIONS.length <= 30);
  });
});

describe("anamnese — telas", () => {
  it("respostas só são buscadas quando a pessoa pede (abrir fica registrado)", () => {
    const page = src("app/(app)/app/clientes/[id]/page.tsx");
    assert.doesNotMatch(page, /get_anamnesis|openAnamnesisAction/);
    assert.match(src("components/app/customer-anamnesis-tab.tsx"), /onClick=\{.*openAnamnesisAction\(record\.id\)/);
  });

  it("fora da impressão e fora de relatórios, exportações e assistente", () => {
    assert.match(src("components/app/customer-anamnesis-tab.tsx"), /print:hidden/);
    for (const file of ["lib/reports/csv.ts", "lib/reports/document.ts", "lib/chat/server/agenda-data.ts"]) assert.doesNotMatch(src(file), /anamnes/i);
  });

  it("o editor não é recriado ao salvar (o aviso de salvo continua na tela)", () => {
    assert.match(src("app/(app)/app/configuracoes/anamnese/page.tsx"), /<AnamnesisTemplateEditor questions=\{template\.questions\} \/>/);
  });

  it("as perguntas usadas são as do servidor, não as que o navegador mandar", () => {
    const actions = src("lib/anamnesis/actions.ts");
    assert.match(actions, /const template = await getAnamnesisTemplate\(current\.company\.id\)/);
    assert.match(actions, /answersFromForm\(template\.questions/);
  });
});

describe("anamnese — texto legal", () => {
  const all = (doc) => JSON.stringify(doc.sections);
  it("diz que o acesso depende de autorização expressa, não de ser profissional", () => {
    assert.match(all(privacyPolicy), /quem um deles autorizar expressamente na equipe/);
    assert.doesNotMatch(all(privacyPolicy), /cadastrado como profissional/);
  });
  it("a única exceção à proibição de dado sensível é a ficha", () => {
    assert.match(all(termsOfUse), /A única exceção são os dados de saúde na ficha de anamnese/);
    assert.ok(termsOfUse.sections.some((s) => s.id === "anamnese"));
  });
});
