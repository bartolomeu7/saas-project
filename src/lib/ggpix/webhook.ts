/**
 * Webhook da GGPIX (ggpixapi.com/docs, lida em 18/12/2026) — funções PURAS, sem rede e sem banco.
 *
 * A assinatura é opcional na GGPIX (configurada no painel dela); o Prime Ges EXIGE: cabeçalho
 * `X-Webhook-Signature: t=<segundos>,v1=<hex>`, HMAC-SHA256 de `<t>.<corpo bruto>` com o segredo, no máximo 5 minutos.
 * Mesmo assinado, o corpo só diz QUAL pagamento consultar: status e valor vêm de `GET /transactions/{id}`.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { InternalPaymentStatus } from "../misticpay/webhook.ts";

/** A documentação não fixa o formato do segredo; abaixo disto é engano de configuração. */
export const MIN_WEBHOOK_SECRET_LENGTH = 16;
export const SIGNATURE_TOLERANCE_SECONDS = 300;

/** Valor desconhecido => null (o chamador ignora: nunca vira "pago"). Só COMPLETE libera acesso. */
export function mapGGPixStatus(status: unknown): InternalPaymentStatus | null {
  switch (status) {
    case "COMPLETE":
      return "paid";
    case "PENDING":
      return "pending";
    case "FAILED":
      return "failed";
    case "CANCELED":
      return "cancelled";
    default:
      return null;
  }
}

export function verifySignature(rawBody: string, header: string | null, secret: string, nowSeconds = Date.now() / 1000): boolean {
  const match = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/i.exec(header?.trim() ?? "");
  if (!match || !secret) return false;
  const timestamp = match[1]!;
  const signature = match[2]!;
  if (Math.abs(nowSeconds - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

/** URL que vai em `webhookUrl` na cobrança e que também se cadastra no painel da GGPIX. */
export function buildWebhookUrl(origin: string | null): string | null {
  return origin ? `${origin}/api/webhooks/ggpix` : null;
}

export type ParsedNotice =
  | { ok: true; transactionId: string; externalId: string | null }
  | { ok: false; reason: "not_object" | "not_pix_in" | "no_transaction" };

const text = (value: unknown): string => (typeof value === "string" ? value.trim().slice(0, 120) : "");

export function parsePixInNotice(body: unknown): ParsedNotice {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, reason: "not_object" };
  const root = body as Record<string, unknown>;
  if (root.type !== "PIX_IN") return { ok: false, reason: "not_pix_in" };
  const transactionId = text(root.transactionId);
  if (!transactionId) return { ok: false, reason: "no_transaction" };
  return { ok: true, transactionId, externalId: text(root.externalId) || null };
}
