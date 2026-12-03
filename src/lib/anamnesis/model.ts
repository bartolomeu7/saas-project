/** Ficha de anamnese: tipos e contas puras. As regras de acesso e de gravação são do banco. */

export type QuestionType = "yes_no" | "text" | "choice";

export interface Question {
  label: string;
  type: QuestionType;
  options?: string[];
}

export interface Answer {
  label: string;
  value: string;
}

export type AnamnesisAccess = "manager" | "allowed" | "member";

export const MAX_QUESTIONS = 30;

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  yes_no: "Sim ou não",
  text: "Texto livre",
  choice: "Escolha entre opções",
};

/** Modelo usado enquanto a empresa não grava o dela. */
export const DEFAULT_QUESTIONS: Question[] = [
  { label: "Tem alguma alergia? Qual?", type: "text" },
  { label: "Usa algum medicamento? Qual?", type: "text" },
  { label: "Está grávida ou amamentando?", type: "yes_no" },
  { label: "Tem pele sensível ou alguma condição de pele?", type: "yes_no" },
  { label: "Observações importantes para o atendimento", type: "text" },
];

/** Menor de 18 anos na data de hoje ("AAAA-MM-DD"). Sem data de nascimento não dá para saber. */
export function isMinor(birthDate: string | null | undefined, today: string): boolean {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}/.test(birthDate)) return false;
  const limit = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  return birthDate.slice(0, 10) > limit;
}

/** Respostas do formulário na ordem das perguntas (campos "q0", "q1"…). */
export function answersFromForm(questions: readonly Question[], read: (name: string) => string): Answer[] {
  return questions.map((question, i) => {
    const raw = read(`q${i}`).trim();
    const allowed = question.type === "yes_no" ? ["Sim", "Não"] : question.type === "choice" ? (question.options ?? []) : null;
    return { label: question.label, value: allowed && !allowed.includes(raw) ? "" : raw };
  });
}

/** Perguntas vindas do editor → o que vai para o banco; devolve a mensagem do primeiro problema. */
export function cleanQuestions(rows: readonly { label: string; type: string; options: string }[]): { questions: Question[] } | { error: string } {
  const filled = rows.filter((r) => r.label.trim() !== "");
  if (filled.length === 0) return { error: "A ficha precisa de ao menos uma pergunta." };
  if (filled.length > MAX_QUESTIONS) return { error: `Máximo de ${MAX_QUESTIONS} perguntas.` };
  const questions: Question[] = [];
  for (const row of filled) {
    const label = row.label.trim();
    if (label.length < 3 || label.length > 200) return { error: "Cada pergunta precisa de 3 a 200 letras." };
    if (row.type !== "yes_no" && row.type !== "text" && row.type !== "choice") return { error: "Tipo de pergunta inválido." };
    if (row.type !== "choice") {
      questions.push({ label, type: row.type });
      continue;
    }
    const options = row.options.split(",").map((o) => o.trim()).filter(Boolean);
    if (options.length < 2 || options.length > 10 || options.some((o) => o.length > 60)) {
      return { error: `"${label}": informe de 2 a 10 opções separadas por vírgula.` };
    }
    questions.push({ label, type: "choice", options });
  }
  return { questions };
}
