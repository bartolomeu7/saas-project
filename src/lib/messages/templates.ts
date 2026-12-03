/** Mensagens prontas do WhatsApp: tipos, texto padrão e preenchimento. Regras puras, usadas no servidor e no navegador. */

export type MessageKind = "confirmation" | "reminder" | "charge" | "birthday";

/** Só o que a empresa personalizou; o que faltar usa o padrão. */
export type MessageTemplates = Partial<Record<MessageKind, string>>;

export const MAX_TEMPLATE_LENGTH = 1000;

export const PLACEHOLDER_HELP: Record<string, string> = {
  nome: "primeiro nome do cliente",
  empresa: "nome da sua empresa",
  servico: "serviço do atendimento",
  quando: "dia e hora do atendimento",
  profissional: "quem vai atender",
  itens: "lista das vendas em aberto",
  total: "valor total em aberto",
};

const APPOINTMENT_FIELDS = ["nome", "empresa", "servico", "quando", "profissional"];
const APPOINTMENT_SAMPLE = {
  nome: "Maria",
  servico: "Lavagem simples",
  quando: "sexta-feira, 04/12 às 14:30",
  profissional: "Ana",
};

export const MESSAGE_KINDS: readonly {
  kind: MessageKind;
  title: string;
  description: string;
  placeholders: readonly string[];
  defaultBody: string;
  sample: Record<string, string>;
}[] = [
  {
    kind: "confirmation",
    title: "Pedir confirmação",
    description: "Botão do atendimento agendado.",
    placeholders: APPOINTMENT_FIELDS,
    defaultBody: "Olá, {nome}! Aqui é {empresa}. Seu horário de {servico} está marcado para {quando}, com {profissional}. Pode confirmar?",
    sample: APPOINTMENT_SAMPLE,
  },
  {
    kind: "reminder",
    title: "Lembrete",
    description: "Botão do atendimento confirmado.",
    placeholders: APPOINTMENT_FIELDS,
    defaultBody: "Olá, {nome}! Aqui é {empresa}. Lembrete do seu horário de {servico}: {quando}, com {profissional}. Até lá!",
    sample: APPOINTMENT_SAMPLE,
  },
  {
    kind: "charge",
    title: "Cobrança",
    description: "Botão em Financeiro → Contas a receber.",
    placeholders: ["nome", "empresa", "itens", "total"],
    defaultBody: "Olá, {nome}! Aqui é {empresa}.\nEm aberto no seu nome:\n{itens}\nTotal: {total}\nPode me avisar quando conseguir acertar? Obrigado!",
    sample: { nome: "Maria", itens: "• 02/12/2026 (Lavagem simples): R$ 50,00", total: "R$ 50,00" },
  },
  {
    kind: "birthday",
    title: "Aniversário",
    description: "Botão da lista de aniversariantes.",
    placeholders: ["nome", "empresa"],
    defaultBody: "Olá, {nome}! Aqui é {empresa}. Feliz aniversário! Desejamos um ótimo dia.",
    sample: { nome: "Maria" },
  },
];

export function messageKind(kind: string) {
  return MESSAGE_KINDS.find((row) => row.kind === kind);
}

const PLACEHOLDER = /\{([a-zà-ú_]+)\}/gi;

/** Marcadores escritos no texto que aquele tipo de mensagem não preenche (erro de digitação chegaria ao cliente). */
export function unknownPlaceholders(kind: MessageKind, body: string): string[] {
  const allowed = messageKind(kind)?.placeholders ?? [];
  return [...new Set([...body.matchAll(PLACEHOLDER)].map((match) => match[1]!).filter((name) => !allowed.includes(name)))];
}

/** Chaves que sobram fora dos marcadores: "{ nome }", "{{nome}}" ou "{nome" chegariam assim ao cliente. */
export function hasStrayBraces(body: string): boolean {
  return /[{}]/.test(body.replace(PLACEHOLDER, ""));
}

export const STRAY_BRACES_MESSAGE = "Confira as chaves: escreva o marcador sem espaços e com uma chave de cada lado, como {nome}.";

/** Usado quando o atendimento não tem o dado: a frase continua fazendo sentido. */
const FALLBACK: Record<string, string> = { servico: "atendimento", profissional: "nossa equipe" };

/** Troca os marcadores pelos dados; marcador desconhecido fica como está. Sem nome, "Olá, !" vira "Olá!". */
export function renderTemplate(body: string, values: Record<string, string | null | undefined>): string {
  return body
    .replace(PLACEHOLDER, (whole, name: string) => {
      // hasOwn: "{constructor}" escrito no texto não pode puxar nada do protótipo
      if (!Object.hasOwn(PLACEHOLDER_HELP, name)) return whole;
      return values[name] || FALLBACK[name] || "";
    })
    .replace(/,[ \t]*(?=[!.?])/g, "");
}
