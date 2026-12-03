/** Importação de clientes (contatos do celular e planilha CSV): contas puras, sem acesso ao banco. */

export const MAX_IMPORT = 200;

export interface ImportRow {
  name: string;
  phone: string;
  email?: string;
  /** "AAAA-MM-DD" (aceita "DD/MM/AAAA" na entrada) */
  birthDate?: string;
}

export interface ImportInvalid {
  row: ImportRow;
  reason: string;
}

export interface ImportPlan {
  ready: ImportRow[];
  duplicates: ImportRow[];
  invalid: ImportInvalid[];
  /** linhas além de MAX_IMPORT, ignoradas */
  overLimit: number;
}

/** Chave de comparação do telefone: os 11 últimos dígitos (mesma regra do pedido online). */
export function phoneKey(raw: string | null | undefined): string {
  return (raw ?? "").replace(/\D/g, "").slice(-11);
}

/** "AAAA-MM-DD" ou "DD/MM/AAAA" → "AAAA-MM-DD"; vazio → ""; inválido/futuro/antes de 1900 → null. */
export function normalizeBirthDate(raw: string | undefined, today = new Date().toISOString().slice(0, 10)): string | null {
  const value = (raw ?? "").trim();
  if (!value) return "";
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  const iso = br ? `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}` : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  if (!iso) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  return iso >= "1900-01-01" && iso <= today ? iso : null;
}

/** O Excel em português salva CSV em ANSI (Windows-1252): se não for UTF-8 válido, lê como ANSI para não perder os acentos. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** CSV simples (aspas duplas, separador `;` `,` ou tab detectado na primeira linha, BOM e quebras CRLF). */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].map((s) => [s, firstLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const HEADERS: Record<keyof ImportRow, string[]> = {
  name: ["nome", "name", "cliente"],
  phone: ["telefone", "phone", "celular", "whatsapp", "fone", "tel"],
  email: ["email", "e-mail"],
  birthDate: ["nascimento", "data de nascimento", "aniversario", "birth", "birthdate"],
};

/** Linhas da planilha → clientes. Com cabeçalho reconhecido usa as colunas pelo nome; sem cabeçalho, nome e telefone. */
export function rowsFromCsv(text: string): ImportRow[] {
  const table = parseCsv(text);
  if (!table.length) return [];
  const head = table[0]!.map(norm);
  const find = (key: keyof ImportRow) => head.findIndex((h) => HEADERS[key].includes(h));
  const hasHeader = find("name") >= 0;
  const col = hasHeader
    ? { name: find("name"), phone: find("phone"), email: find("email"), birthDate: find("birthDate") }
    : { name: 0, phone: 1, email: -1, birthDate: -1 };
  return (hasHeader ? table.slice(1) : table).map((cells) => {
    const get = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");
    return { name: get(col.name), phone: get(col.phone), email: get(col.email), birthDate: get(col.birthDate) };
  });
}

/** Separa o que entra, o que já existe (ou se repete na própria lista) e o que está inválido. */
export function planImport(rows: readonly ImportRow[], existingKeys: ReadonlySet<string>, today?: string): ImportPlan {
  const plan: ImportPlan = { ready: [], duplicates: [], invalid: [], overLimit: Math.max(0, rows.length - MAX_IMPORT) };
  // O mesmo número com e sem DDD conta como repetido: o curto (8 ou 9 dígitos) é o fim do completo.
  const local = (key: string) => (key.length >= 10 ? key.slice(2) : key);
  const seen = new Set<string>();
  const locals = new Set<string>();
  const short = new Set<string>();
  const remember = (key: string) => {
    seen.add(key);
    locals.add(local(key));
    if (key.length < 10) short.add(key);
  };
  const known = (key: string) => seen.has(key) || (key.length < 10 ? locals.has(key) : short.has(local(key)));
  existingKeys.forEach(remember);
  for (const raw of rows.slice(0, MAX_IMPORT)) {
    const row: ImportRow = {
      name: String(raw.name ?? "").replace(/\s+/g, " ").trim(),
      phone: String(raw.phone ?? "").trim(),
      email: String(raw.email ?? "").trim().toLowerCase(),
      birthDate: String(raw.birthDate ?? "").trim(),
    };
    const digits = row.phone.replace(/\D/g, "");
    const birth = normalizeBirthDate(row.birthDate, today);
    const reason =
      row.name.length < 2 || row.name.length > 160 || !/\p{L}/u.test(row.name)
        ? "nome inválido"
        : !/^[\d\s()+\-.]+$/.test(row.phone) || digits.length < 8 || digits.length > 15
          ? "telefone inválido ou ausente"
          : row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)
            ? "e-mail inválido"
            : birth === null
              ? "data de nascimento inválida"
              : null;
    if (reason) {
      plan.invalid.push({ row, reason });
      continue;
    }
    const key = phoneKey(row.phone);
    if (known(key)) plan.duplicates.push(row);
    else {
      remember(key);
      plan.ready.push({ ...row, birthDate: birth ?? "" });
    }
  }
  return plan;
}
