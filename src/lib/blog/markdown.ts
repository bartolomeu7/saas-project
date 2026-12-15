/**
 * Texto dos artigos do blog. Formato simples, escrito por quem publica (painel do administrador) ou no código:
 *   ## Subtítulo   ### Sub-subtítulo   - lista   1. lista numerada   > mensagem pronta   | tabela |   ![texto](img:2)
 * Dentro do texto: **negrito** e [rótulo](/caminho) (só links do próprio site). Regras puras, sem acesso a banco.
 */

export type BlogBlock =
  | { h2: string; id?: string }
  | { h3: string }
  | { p: string }
  | { ul: string[] }
  | { ol: string[] }
  | { quote: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { img: number };

export const BLOG_IMAGE_SLOTS = 3;

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

export function parseMarkdown(md: string): BlogBlock[] {
  const blocks: BlogBlock[] = [];
  const used = new Set<string>();
  let para: string[] = [];
  let list: { kind: "ul" | "ol"; items: string[] } | null = null;
  let quote: string[] = [];
  let table: string[][] = [];

  const flush = () => {
    if (para.length) blocks.push({ p: para.join(" ") });
    if (list) blocks.push(list.kind === "ul" ? { ul: list.items } : { ol: list.items });
    if (quote.length) blocks.push({ quote });
    if (table.length) {
      const [head = [], ...rest] = table;
      blocks.push({ table: { head, rows: rest.filter((row) => !row.every((cell) => /^:?-{2,}:?$/.test(cell))) } });
    }
    para = [];
    list = null;
    quote = [];
    table = [];
  };

  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    let match: RegExpExecArray | null;
    if (!line) flush();
    else if ((match = /^## (.+)$/.exec(line))) {
      flush();
      let id = slugify(match[1]!) || "secao";
      for (let n = 2; used.has(id); n++) id = `${slugify(match[1]!) || "secao"}-${n}`;
      used.add(id);
      blocks.push({ h2: match[1]!, id });
    } else if ((match = /^### (.+)$/.exec(line))) {
      flush();
      blocks.push({ h3: match[1]! });
    } else if ((match = /^!\[[^\]]*\]\(img:([1-9])\)$/.exec(line))) {
      flush();
      blocks.push({ img: Number(match[1]) });
    } else if ((match = /^[-*] (.+)$/.exec(line))) {
      if (list?.kind !== "ul") flush();
      list ??= { kind: "ul", items: [] };
      list.items.push(match[1]!);
    } else if ((match = /^\d+\. (.+)$/.exec(line))) {
      if (list?.kind !== "ol") flush();
      list ??= { kind: "ol", items: [] };
      list.items.push(match[1]!);
    } else if ((match = /^> ?(.*)$/.exec(line))) {
      if (!quote.length) flush();
      quote.push(match[1]!);
    } else if (line.startsWith("|")) {
      if (!table.length) flush();
      table.push(cells(line));
    } else {
      if (list || quote.length || table.length) flush();
      para.push(line);
    }
  }
  flush();
  return blocks;
}

/** Texto corrido de um bloco (para contar, procurar e conferir). */
export function blockText(block: BlogBlock): string {
  if ("h2" in block) return block.h2;
  if ("h3" in block) return block.h3;
  if ("p" in block) return block.p;
  if ("ul" in block) return block.ul.join(" ");
  if ("ol" in block) return block.ol.join(" ");
  if ("quote" in block) return block.quote.join(" ");
  if ("table" in block) return [...block.table.head, ...block.table.rows.flat()].join(" ");
  return "";
}

export const bodyText = (blocks: BlogBlock[]) => blocks.map(blockText).join("\n");

/** Minutos de leitura (cerca de 200 palavras por minuto), no mínimo 1. */
export function readingMinutes(blocks: BlogBlock[]): number {
  const words = bodyText(blocks).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Perguntas e respostas da seção "Perguntas frequentes" (### pergunta, texto abaixo), para o FAQ do artigo. */
export function faqOf(blocks: BlogBlock[]): { question: string; answer: string }[] {
  const start = blocks.findIndex((b) => "h2" in b && /^perguntas frequentes$/i.test(b.h2));
  if (start < 0) return [];
  const out: { question: string; answer: string }[] = [];
  for (const block of blocks.slice(start + 1)) {
    if ("h2" in block) break;
    if ("h3" in block) out.push({ question: block.h3, answer: "" });
    else if (out.length && "p" in block) out[out.length - 1]!.answer += (out[out.length - 1]!.answer ? " " : "") + block.p;
  }
  return out.filter((item) => item.answer);
}
