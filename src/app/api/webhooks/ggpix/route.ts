import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyGGPixPayment } from "@/lib/billing/confirm-payment";
import { MIN_WEBHOOK_SECRET_LENGTH, parsePixInNotice, verifySignature } from "@/lib/ggpix/webhook";
import { paymentIdFromNotice } from "@/lib/misticpay/webhook";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type DeliveryOutcome = "processed" | "payment_not_found" | "ignored" | "error";

/** Registra a entrega para /admin/integrations: só resultado e id externo, nunca o corpo, dados do pagador ou segredo. */
async function recordDelivery(delivery: { externalId: string; paymentId: string | null; outcome: DeliveryOutcome; detail?: string }) {
  try {
    await createAdminClient().from("webhook_deliveries").insert({
      provider: "ggpix",
      external_id: delivery.externalId.slice(0, 200),
      payment_id: delivery.paymentId,
      outcome: delivery.outcome,
      detail: delivery.detail?.slice(0, 300) ?? null,
    });
  } catch {
    console.error("[webhook] não foi possível registrar a entrega.");
  }
}

/**
 * Webhook público da GGPix (https://primeges.com.br/api/webhooks/ggpix), evento PIX_IN.
 *
 * Exige a assinatura HMAC (GGPIX_WEBHOOK_SECRET, o mesmo do painel da GGPix) ANTES de interpretar o corpo, e ainda assim
 * confirma status e valor em `GET /transactions/{id}`. Entregas repetidas não concedem acesso em dobro (payment_events é
 * único por provedor + `<transactionId>:<status>`). Falha transitória => 503 para a GGPix repetir (ela desiste em cerca de
 * 30 s; depois disso vale o "Já paguei" ou a reverificação no admin).
 */
export async function POST(request: Request) {
  const secret = process.env.GGPIX_WEBHOOK_SECRET?.trim() ?? "";
  if (secret.length < MIN_WEBHOOK_SECRET_LENGTH) {
    console.error("[webhook] GGPIX_WEBHOOK_SECRET não configurado (ou curto demais): entrega recusada.");
    return NextResponse.json({ error: "Webhook não configurado." }, { status: 503 });
  }

  const raw = await request.text();
  if (!verifySignature(raw, request.headers.get("x-webhook-signature"), secret)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ received: true });
  }

  const parsed = parsePixInNotice(json);
  if (!parsed.ok) return NextResponse.json({ received: true, ignored: parsed.reason });
  const { transactionId } = parsed;

  const admin = createAdminClient();
  const find = async (column: "id" | "provider_transaction_id", value: string) => {
    const { data, error } = await admin.from("subscription_payments").select("id").eq("provider", "ggpix").eq(column, value).maybeSingle();
    if (error) throw new Error("consulta");
    return data?.id ?? null;
  };

  let paymentId: string | null;
  try {
    const ours = parsed.externalId ? paymentIdFromNotice(parsed.externalId) : null;
    paymentId = (await find("provider_transaction_id", transactionId)) ?? (ours ? await find("id", ours) : null);
  } catch {
    return NextResponse.json({ error: "Tente novamente." }, { status: 503 });
  }

  if (!paymentId) {
    // transação da conta GGPix que não é assinatura do Prime Ges
    await recordDelivery({ externalId: transactionId, paymentId: null, outcome: "payment_not_found", detail: "Nenhum pagamento local com esta transação." });
    return NextResponse.json({ received: true });
  }

  let outcome: DeliveryOutcome = "processed";
  let detail: string | undefined;
  let transient = false;
  try {
    const result = await verifyGGPixPayment(paymentId);
    if (!result.ok) {
      outcome = "error";
      detail = result.message ?? "Não foi possível confirmar o pagamento.";
      transient = result.transient === true;
    } else {
      detail = `Situação confirmada na GGPix: ${result.status}.`;
    }
  } catch {
    outcome = "error";
    detail = "Erro inesperado ao confirmar o pagamento.";
    transient = true;
  }

  await recordDelivery({ externalId: transactionId, paymentId, outcome, detail });

  if (transient) return NextResponse.json({ error: "Tente novamente." }, { status: 503 });
  return NextResponse.json({ received: true });
}
