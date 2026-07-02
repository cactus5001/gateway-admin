import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchantKey, touchMerchantKey } from "@/lib/auth-guard";
import { appendLog } from "@/lib/audit-log";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";
import { fireWebhook, buildTransactionWebhookPayload } from "@/lib/webhook";

/**
 * POST /api/v1/payments/verify
 * Public merchant endpoint. Cross-references the customer-submitted
 * transaction against the gateway's captured SMS/notification records.
 *
 * Verification logic (ALL must be true):
 *  1. transaction_id EXISTS in transactions table
 *  2. transaction_id is UNIQUE (DB enforces; double-verify = reject)
 *  3. sender_number MATCHES captured sender_number
 *  4. Transaction status IS 'VERIFIED' (captured by gateway device)
 *  5. Amount >= payment_intent gross_amount
 *  6. Transaction captured within last 30 minutes
 *
 * NOTE: Always returns 200 (with verified:false on failure) to prevent
 * enumeration attacks. Reason codes are returned for legitimate debugging.
 */
export async function POST(req: NextRequest) {
  const { key, response } = await requireMerchantKey(req);
  if (response) return response;
  if (!key) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  await touchMerchantKey(key.id);

  const meta = extractRequestMeta(req);
  const actorId = `merchant:${key.id}`;

  const body = await req.json().catch(() => ({}));
  const paymentIntentId = String(body?.payment_intent_id || "");
  const transactionId = String(body?.transaction_id || "").trim();
  const senderNumber = String(body?.sender_number || "").trim();

  if (!paymentIntentId || !transactionId || !senderNumber) {
    return NextResponse.json(
      { status: "error", error: "payment_intent_id, transaction_id, and sender_number are required." },
      { status: 422 },
    );
  }

  // Helper to record a rejection audit event inline.
  const recordRejection = (reason: string, extraDetail?: Record<string, unknown>) =>
    recordAuditEvent({
      category: "payment_intent",
      action: "payment_intent.verification_failed",
      severity: "warning",
      message: `Payment intent verification rejected: ${reason}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId,
      targetType: "payment_intent",
      targetId: paymentIntentId,
      detail: { reason, transactionId, keyLabel: key.label, ...extraDetail },
    });

  // 1. Find the payment intent
  const intent = await db.paymentIntent.findUnique({ where: { id: paymentIntentId } });
  if (!intent) {
    await recordRejection("PAYMENT_INTENT_NOT_FOUND");
    return NextResponse.json({ verified: false, reason: "PAYMENT_INTENT_NOT_FOUND" });
  }
  if (intent.status === "VERIFIED") {
    // Already verified — this intent is spent
    await recordRejection("DUPLICATE_TRANSACTION", { intentStatus: intent.status });
    return NextResponse.json({ verified: false, reason: "DUPLICATE_TRANSACTION" });
  }
  if (intent.expiresAt < new Date()) {
    await recordRejection("EXPIRED", { expiresAt: intent.expiresAt.toISOString() });
    return NextResponse.json({ verified: false, reason: "EXPIRED" });
  }

  // 2. Find the transaction captured by the gateway device
  const txn = await db.transaction.findUnique({
    where: { transactionId },
  });

  if (!txn) {
    await recordRejection("TRANSACTION_NOT_FOUND");
    return NextResponse.json({ verified: false, reason: "TRANSACTION_NOT_FOUND" });
  }

  // 3. UNIQUE (FRAUD PREVENTION) — a captured transaction can only ever
  //    satisfy ONE payment-intent verification. Once merchantApiKeyId is set
  //    (assigned on a prior successful verify), any subsequent attempt —
  //    same or different merchant, same or different intent — is rejected.
  //    This is enforced at the application layer here; the DB UNIQUE
  //    constraint on transaction_id additionally prevents duplicate captures.
  if (txn.merchantApiKeyId) {
    await recordRejection("DUPLICATE_TRANSACTION", { alreadyAssigned: true });
    return NextResponse.json({ verified: false, reason: "DUPLICATE_TRANSACTION" });
  }

  // 4. sender_number must match
  if (txn.senderNumber !== senderNumber) {
    await recordRejection("SENDER_MISMATCH", {
      expected: txn.senderNumber,
      provided: senderNumber,
    });
    return NextResponse.json({ verified: false, reason: "SENDER_MISMATCH" });
  }

  // 5. Status must be VERIFIED (captured by device)
  if (txn.status !== "VERIFIED") {
    await recordRejection("NOT_YET_CAPTURED", { txnStatus: txn.status });
    return NextResponse.json({ verified: false, reason: "NOT_YET_CAPTURED" });
  }

  // 6. Amount >= intent gross
  if (txn.grossAmount < intent.grossAmount - 0.01) {
    await recordRejection("AMOUNT_INSUFFICIENT", {
      txnGross: txn.grossAmount,
      intentGross: intent.grossAmount,
    });
    return NextResponse.json({ verified: false, reason: "AMOUNT_INSUFFICIENT" });
  }

  // 7. Captured within last 30 minutes
  const capturedAgo = Date.now() - txn.parsedAt.getTime();
  if (capturedAgo > 30 * 60 * 1000) {
    await recordRejection("EXPIRED", {
      capturedAt: txn.parsedAt.toISOString(),
      capturedAgoMs: capturedAgo,
    });
    return NextResponse.json({ verified: false, reason: "EXPIRED" });
  }

  // SUCCESS — mark intent + transaction as verified-by-this-merchant.
  // If a webhook is configured, fire it SYNCHRONOUSLY and persist the
  // delivery result on the transaction row so the admin Webhooks view has
  // accurate delivery data.
  let webhookResult: { ok: boolean; status: number; deliveredAt: Date; durationMs: number; error?: string } | null = null;
  if (key.webhookUrl && key.webhookSecret) {
    const payload = buildTransactionWebhookPayload("transaction.verified", txn, paymentIntentId);
    webhookResult = await fireWebhook(key.webhookUrl, key.webhookSecret, payload);
  }

  const updatedTxn = await db.transaction.update({
    where: { id: txn.id },
    data: {
      merchantApiKeyId: key.id,
      webhookDelivered: webhookResult?.ok ?? false,
      webhookAttempts: { increment: 1 },
      webhookLastAttemptAt: webhookResult?.deliveredAt ?? new Date(),
      webhookResponseCode: webhookResult?.status || null,
      logs: appendLog(txn.logs, {
        at: new Date().toISOString(),
        event: "MERCHANT_VERIFIED",
        detail: `Verified by merchant key ${key.keyPrefix}...${key.keyPreview} for intent ${paymentIntentId}${webhookResult ? ` · webhook ${webhookResult.ok ? "delivered" : "failed"} (${webhookResult.status})` : ""}`,
      }),
    },
  });

  await db.paymentIntent.update({
    where: { id: paymentIntentId },
    data: { status: "VERIFIED" },
  });

  await broadcast({
    type: "transaction:update",
    payload: {
      ...updatedTxn,
      logs: updatedTxn.logs ? JSON.parse(updatedTxn.logs) : [],
    },
  });

  await recordAuditEvent({
    category: "payment_intent",
    action: "payment_intent.verified",
    severity: "success",
    message: `Payment intent verified: ${txn.platform} · ৳${txn.netAmount} (merchant key ${key.keyPrefix}…${key.keyPreview})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId,
    targetType: "payment_intent",
    targetId: paymentIntentId,
    detail: {
      transactionId: txn.transactionId,
      platform: txn.platform,
      netAmount: txn.netAmount,
      grossAmount: txn.grossAmount,
      keyLabel: key.label,
      webhookConfigured: !!(key.webhookUrl && key.webhookSecret),
      webhookDelivered: webhookResult?.ok ?? null,
      webhookResponseCode: webhookResult?.status ?? null,
    },
  });

  if (webhookResult) {
    await recordAuditEvent({
      category: "webhook",
      action: webhookResult.ok ? "webhook.delivered" : "webhook.failed",
      severity: webhookResult.ok ? "success" : "error",
      message: `Webhook ${webhookResult.ok ? "delivered" : "failed"} for ${txn.transactionId} (${webhookResult.status || webhookResult.error || "no response"})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId,
      targetType: "transaction",
      targetId: txn.id,
      detail: {
        transactionId: txn.transactionId,
        webhookUrl: key.webhookUrl,
        responseCode: webhookResult.status || null,
        durationMs: webhookResult.durationMs,
        error: webhookResult.error,
      },
    });
  }

  return NextResponse.json({
    verified: true,
    net_amount: txn.netAmount,
    captured_at: txn.parsedAt.toISOString(),
    transaction_id: txn.transactionId,
  });
}
