import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { appendLog } from "@/lib/audit-log";
import { broadcast } from "@/lib/realtime";
import { fireWebhook, buildTransactionWebhookPayload } from "@/lib/webhook";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/transactions/[id]/retry-webhook
 * Manually re-fire the webhook for a transaction that already has a merchant
 * key assigned (i.e. has been verified by a merchant). Useful when the
 * initial delivery failed (timeout, 5xx, network error) or the merchant's
 * endpoint was temporarily down.
 *
 * Updates the transaction's webhook tracking fields (attempts, lastAttemptAt,
 * responseCode, delivered) and appends an audit log entry.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const meta = extractRequestMeta(req);

  const txn = await db.transaction.findUnique({
    where: { id },
    include: { merchantApiKey: true },
  });

  if (!txn) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }
  if (!txn.merchantApiKeyId || !txn.merchantApiKey) {
    return NextResponse.json(
      { error: "This transaction has no merchant key assigned — nothing to retry." },
      { status: 422 },
    );
  }
  const key = txn.merchantApiKey;
  if (!key.webhookUrl || !key.webhookSecret) {
    return NextResponse.json(
      { error: "Merchant key has no webhook URL/secret configured." },
      { status: 422 },
    );
  }

  const payload = buildTransactionWebhookPayload(
    "transaction.verified",
    txn,
    // We don't persist the payment_intent_id on the transaction row, so we
    // omit it on retry (the merchant already has the original delivery).
    undefined,
  );

  const result = await fireWebhook(key.webhookUrl, key.webhookSecret, payload);

  const updated = await db.transaction.update({
    where: { id },
    data: {
      webhookDelivered: result.ok,
      webhookAttempts: { increment: 1 },
      webhookLastAttemptAt: result.deliveredAt,
      webhookResponseCode: result.status || null,
      logs: appendLog(txn.logs, {
        at: new Date().toISOString(),
        event: "WEBHOOK_RETRY",
        detail: `Manual retry by admin ${admin.email}: ${result.ok ? "delivered" : "failed"} (${result.status || result.error || "no response"}) in ${result.durationMs}ms`,
      }),
    },
    include: { device: { select: { deviceName: true } } },
  });

  await broadcast({
    type: "transaction:update",
    payload: {
      ...updated,
      logs: updated.logs ? JSON.parse(updated.logs) : [],
      deviceName: updated.device?.deviceName ?? null,
      device: undefined,
    },
  });

  await recordAuditEvent({
    category: "webhook",
    action: "webhook.retried",
    severity: result.ok ? "success" : "error",
    message: `Webhook ${result.ok ? "delivered" : "failed"} on manual retry for ${txn.transactionId} (${result.status || result.error || "no response"})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin.id,
    targetType: "transaction",
    targetId: id,
    detail: {
      transactionId: txn.transactionId,
      webhookUrl: key.webhookUrl,
      responseCode: result.status || null,
      durationMs: result.durationMs,
      error: result.error,
      ok: result.ok,
    },
  });

  return NextResponse.json({
    status: "success",
    ok: result.ok,
    responseCode: result.status || null,
    durationMs: result.durationMs,
    error: result.error,
    transaction: {
      ...updated,
      logs: updated.logs ? JSON.parse(updated.logs) : [],
      deviceName: updated.device?.deviceName ?? null,
      device: undefined,
    },
  });
}
