import "server-only";

/**
 * Cliente HTTP da API da GGPIX (ggpixapi.com/docs, lida em 18/12/2026). Só o que o Prime Ges usa: cobrança Pix
 * (`POST /pix/in`) e consulta de transação (`GET /transactions/{id}`). Nenhum endpoint ou campo inventado.
 *
 * Autenticação: cabeçalho `X-API-Key`. Valores em CENTAVOS na API; aqui entram e saem em REAIS, como no resto do sistema.
 * Domínio reserva oficial (mesmo contrato): https://ggatepixapi.com/api/v1, via GGPIX_API_BASE_URL.
 * Não há ambiente de testes. Nunca loga corpo, cabeçalhos nem segredo.
 */

export class GGPixError extends Error {
  status: number;
  code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "GGPixError";
    this.status = status;
    this.code = code;
  }
}

/** Tempo máximo de cada chamada. Estourou => GGPixError(status 0): quem chama trata como "resultado desconhecido". */
export const GGPIX_TIMEOUT_MS = 12_000;
const DEFAULT_BASE_URL = "https://ggpixapi.com/api/v1";

export function readConfig(env: Record<string, string | undefined> = process.env): { baseUrl: string; apiKey: string } {
  const apiKey = env.GGPIX_API_KEY?.trim();
  if (!apiKey) throw new Error("GGPIX_API_KEY não configurada no ambiente.");
  return { baseUrl: (env.GGPIX_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, ""), apiKey };
}

async function call(path: string, body?: unknown): Promise<Record<string, unknown>> {
  const config = readConfig();
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Accept: "application/json", "X-API-Key": config.apiKey, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(GGPIX_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new GGPixError(timedOut ? "Tempo esgotado ao contatar a GGPix." : "Falha de rede ao contatar a GGPix.", 0);
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    // corpo que não é JSON: tratado abaixo
  }
  const data = json && typeof json === "object" ? (json as Record<string, unknown>) : null;

  if (!response.ok) {
    // o formato do erro não é documentado: aproveita message/error/code se vierem como texto
    const text = [data?.message, data?.error].find((v): v is string => typeof v === "string" && v.trim() !== "");
    const code = typeof data?.code === "string" ? data.code.slice(0, 60) : null;
    throw new GGPixError(text?.slice(0, 300) ?? `GGPix respondeu ${response.status}`, response.status, code);
  }
  // 2xx com corpo ilegível não é resposta confiável: nunca vira "pago" nem "criado"
  if (!data) throw new GGPixError("Resposta inválida da GGPix.", response.status);
  return data;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export interface PixChargeInput {
  /** Valor em REAIS (ex.: 89); vai para a API em centavos. */
  amount: number;
  /** Id do pagamento no Prime Ges: volta no webhook e na consulta. */
  externalId: string;
  description: string;
  payerName: string;
  /** Só dígitos (11 do CPF ou 14 do CNPJ). */
  payerDocument: string;
  webhookUrl?: string;
}

export interface PixCharge {
  transactionId: string;
  /** Código "copia e cola" (serve também para gerar o QR Code). */
  pixCode: string;
}

/** POST /pix/in — cobrança Pix. */
export async function createPixCharge(input: PixChargeInput): Promise<PixCharge> {
  const data = await call("/pix/in", {
    amountCents: Math.round(input.amount * 100),
    description: input.description,
    payerName: input.payerName,
    payerDocument: input.payerDocument,
    externalId: input.externalId,
    ...(input.webhookUrl ? { webhookUrl: input.webhookUrl } : {}),
  });
  const transactionId = text(data.id);
  const pixCode = text(data.pixCopyPaste) || text(data.pixCode);
  if (!transactionId || !pixCode) throw new GGPixError("Resposta inválida da GGPix.", 200);
  return { transactionId, pixCode };
}

export interface TransactionSnapshot {
  id: string;
  /** PENDING | COMPLETE | FAILED | CANCELED */
  status: string;
  type: string | null;
  /** Valor BRUTO em REAIS; null se não vier como inteiro de centavos. */
  amount: number | null;
  externalId: string | null;
  endToEndId: string | null;
}

/**
 * GET /transactions/{id} — FONTE DA VERDADE do status. A documentação não diz a unidade de `amount`; o exemplo (10000 com
 * taxa 77) indica centavos. Se vier em reais, o banco recusa o "pago" por divergência de valor (nunca libera errado).
 */
export async function getTransaction(transactionId: string): Promise<TransactionSnapshot> {
  const data = await call(`/transactions/${encodeURIComponent(transactionId)}`);
  const id = text(data.id);
  const status = text(data.status);
  if (!id || !status) throw new GGPixError("Resposta inválida da GGPix.", 200);
  return {
    id,
    status,
    type: text(data.type) || null,
    amount: Number.isInteger(data.amount) ? (data.amount as number) / 100 : null,
    externalId: text(data.externalId) || null,
    endToEndId: text(data.endToEndId) || null,
  };
}
