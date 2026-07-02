import { hmacSignature } from "@/lib/crypto";

/**
 * Shared webhook delivery helper.
 *
 * Fires a signed POST to the merchant's webhook URL with HMAC signature +
 * timestamp headers (replay-attack protected). Returns a structured result
 * so callers can persist delivery metadata on the transaction row.
 *
 * Used by:
 *  - /api/v1/payments/verify (auto-fire on successful verification)
 *  - /api/transactions/[id]/retry-webhook (manual retry from admin UI)
 */

export interface WebhookPayload {
  event: string;
  gateway_version: string;
  delivered_at: string;
  data: Record<string, unknown>;
}

export interface WebhookDeliveryResult {
  ok: boolean;
  status: number;
  deliveredAt: Date;
  durationMs: number;
  error?: string;
}

export async function fireWebhook(
  url: string,
  secret: string,
  payload: WebhookPayload,
): Promise<WebhookDeliveryResult> {
  const rawBody = JSON.stringify(payload);
  const signature = hmacSignature(secret, rawBody);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const startedAt = Date.now();

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Gateway-Signature": signature,
        "X-Gateway-Timestamp": timestamp,
      },
      body: rawBody,
      signal: AbortSignal.timeout(10000),
    });
    return {
      ok: res.ok,
      status: res.status,
      deliveredAt: new Date(),
      durationMs: Date.now() - startedAt,
    };
  } catch (e: any) {
    return {
      ok: false,
      status: 0,
      deliveredAt: new Date(),
      durationMs: Date.now() - startedAt,
      error: e?.message || "fetch_failed",
    };
  }
}

/**
 * Build the standard webhook payload for a transaction event.
 */
export function buildTransactionWebhookPayload(
  event: string,
  txn: {
    transactionId: string;
    platform: string;
    transactionType: string;
    senderNumber: string;
    grossAmount: number;
    cashoutCharge: number;
    netAmount: number;
    status: string;
    parsedAt: Date;
  },
  paymentIntentId?: string,
): WebhookPayload {
  return {
    event,
    gateway_version: "1.0.0",
    delivered_at: new Date().toISOString(),
    data: {
      transaction_id: txn.transactionId,
      platform: txn.platform,
      type: txn.transactionType,
      sender_number: txn.senderNumber,
      gross_amount: txn.grossAmount,
      cashout_charge: txn.cashoutCharge,
      net_amount: txn.netAmount,
      status: txn.status,
      captured_at: txn.parsedAt.toISOString(),
      ...(paymentIntentId ? { payment_intent_id: paymentIntentId } : {}),
    },
  };
}
