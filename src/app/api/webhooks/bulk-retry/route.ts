import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { broadcast } from "@/lib/realtime";
import { fireWebhook, buildTransactionWebhookPayload } from "@/lib/webhook";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/webhooks/bulk-retry
 * Bulk-retry failed webhook deliveries. Accepts `{ ids: string[] }` (max 50).
 * For each ID, finds the transaction, verifies it has a webhook URL configured,
 * then attempts to deliver the webhook.
 * Returns `{ retried: number, succeeded: number, failed: number, results: [...] }`.
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const meta = extractRequestMeta(req);
  let body: { ids?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { ids } = body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json(
      { error: "ids must be a non-empty array of transaction IDs." },
      { status: 422 },
    );
  }
  if (ids.length > 50) {
    return NextResponse.json(
      { error: "Maximum 50 IDs per bulk retry request." },
      { status: 422 },
    );
  }

  const results: { id: string; ok: boolean; responseCode: number | null }[] = [];
  let succeeded = 0;
  let failed = 0;

  for (const id of ids) {
    if (typeof id !== "string") {
      results.push({ id: String(id), ok: false, responseCode: null });
      failed++;
      continue;
    }

    const txn = await db.transaction.findUnique({
      where: { id },
      include: { merchantApiKey: true },
    });

    if (!txn) {
      results.push({ id, ok: false, responseCode: null });
      failed++;
      continue;
    }

    if (!txn.merchantApiKeyId || !txn.merchantApiKey) {
      results.push({ id, ok: false, responseCode: null });
      failed++;
      continue;
    }

    const key = txn.merchantApiKey;
    if (!key.webhookUrl || !key.webhookSecret) {
      results.push({ id, ok: false, responseCode: null });
      failed++;
      continue;
    }

    try {
      const payload = buildTransactionWebhookPayload(
        "transaction.verified",
        txn,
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

      if (result.ok) {
        succeeded++;
      } else {
        failed++;
      }
      results.push({ id, ok: result.ok, responseCode: result.status || null });
    } catch {
      failed++;
      results.push({ id, ok: false, responseCode: null });
    }
  }

  await recordAuditEvent({
    category: "webhook",
    action: "webhook.bulk_retry",
    severity: succeeded > 0 ? "success" : "error",
    message: `Bulk webhook retry: ${succeeded} succeeded, ${failed} failed out of ${ids.length} total`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin.id,
    targetType: "transaction",
    targetId: ids.join(","),
    detail: {
      totalIds: ids.length,
      succeeded,
      failed,
    },
  });

  return NextResponse.json({
    retried: ids.length,
    succeeded,
    failed,
    results,
  });
}
