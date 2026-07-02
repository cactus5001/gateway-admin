import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { buildTransactionWebhookPayload } from "@/lib/webhook";
import { hmacSignature } from "@/lib/crypto";

/**
 * GET /api/webhooks/[id]
 * Returns the full webhook delivery context for a transaction:
 *  - The transaction row (with merchant key + device name + parsed logs)
 *  - A reconstructed webhook payload preview (what would be / was sent)
 *  - The HMAC signature + timestamp headers that accompany the delivery
 *  - Audit events targeting this transaction (category=webhook)
 *
 * The `id` parameter is the Transaction.id (cuid), not the transactionId
 * string. We accept both — first try by id, then by transactionId.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  void req;

  // Try by primary id first, then by transactionId (the public-facing ref)
  let txn = await db.transaction.findUnique({
    where: { id },
    include: {
      merchantApiKey: true,
      device: { select: { deviceName: true } },
    },
  });

  if (!txn) {
    txn = await db.transaction.findUnique({
      where: { transactionId: id },
      include: {
        merchantApiKey: true,
        device: { select: { deviceName: true } },
      },
    });
  }

  if (!txn) {
    return NextResponse.json(
      { error: "Transaction not found." },
      { status: 404 },
    );
  }

  // Reconstruct the webhook payload (the same shape that fireWebhook would send)
  let payload: Record<string, unknown> | null = null;
  let headers: { signature: string; timestamp: string; contentType: string } | null = null;
  if (txn.merchantApiKey?.webhookSecret) {
    const built = buildTransactionWebhookPayload(
      "transaction.verified",
      {
        transactionId: txn.transactionId,
        platform: txn.platform,
        transactionType: txn.transactionType,
        senderNumber: txn.senderNumber,
        grossAmount: txn.grossAmount,
        cashoutCharge: txn.cashoutCharge,
        netAmount: txn.netAmount,
        status: txn.status,
        parsedAt: txn.parsedAt,
      },
      undefined,
    );
    payload = built as unknown as Record<string, unknown>;
    const rawBody = JSON.stringify(built);
    const sig = hmacSignature(txn.merchantApiKey.webhookSecret, rawBody);
    headers = {
      signature: `${sig.slice(0, 24)}…${sig.slice(-12)}`,
      timestamp: Math.floor(Date.now() / 1000).toString(),
      contentType: "application/json",
    };
  }

  // Parse logs JSON
  let logs: unknown[] = [];
  try {
    logs = txn.logs ? JSON.parse(txn.logs) : [];
  } catch {
    logs = [];
  }

  // Audit events for this transaction (webhook + transaction categories)
  const auditEvents = await db.auditEvent.findMany({
    where: {
      OR: [
        { targetType: "transaction", targetId: txn.id },
        { category: "webhook", targetId: txn.id },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return NextResponse.json({
    transaction: {
      id: txn.id,
      transactionId: txn.transactionId,
      platform: txn.platform,
      transactionType: txn.transactionType,
      senderNumber: txn.senderNumber,
      grossAmount: txn.grossAmount,
      cashoutCharge: txn.cashoutCharge,
      netAmount: txn.netAmount,
      status: txn.status,
      captureMethod: txn.captureMethod,
      parsedAt: txn.parsedAt.toISOString(),
      createdAt: txn.createdAt.toISOString(),
      webhookDelivered: txn.webhookDelivered,
      webhookAttempts: txn.webhookAttempts,
      webhookLastAttemptAt: txn.webhookLastAttemptAt?.toISOString() || null,
      webhookResponseCode: txn.webhookResponseCode,
      deviceName: txn.device?.deviceName ?? null,
      merchantKey: txn.merchantApiKey
        ? {
            id: txn.merchantApiKey.id,
            label: txn.merchantApiKey.label,
            keyPreview: txn.merchantApiKey.keyPreview,
            webhookUrl: txn.merchantApiKey.webhookUrl,
            webhookSecret: txn.merchantApiKey.webhookSecret,
          }
        : null,
      logs,
    },
    payload,
    headers,
    auditEvents: auditEvents.map((e) => ({
      id: e.id,
      category: e.category,
      action: e.action,
      severity: e.severity,
      message: e.message,
      detail: e.detail,
      createdAt: e.createdAt.toISOString(),
    })),
  });
}
