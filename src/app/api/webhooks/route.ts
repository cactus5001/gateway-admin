import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/webhooks
 * Lists transactions that have (or had) a webhook delivery context — i.e.
 * transactions that have been claimed by a merchant key (merchantApiKeyId
 * is set) — so the admin can see the webhook delivery queue + retry failed
 * deliveries.
 *
 * Query params:
 *  - status: "delivered" | "failed" | "pending" | "ALL"
 *  - platform: "bKash" | "Nagad" | "ALL"
 *  - q: transaction id search
 *  - limit, offset
 *
 * Returns rows + aggregate stats (delivered count, failed count, pending
 * count, success rate, total attempts).
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const status = url.searchParams.get("status") || "ALL";
  const platform = url.searchParams.get("platform") || "ALL";
  const q = url.searchParams.get("q");
  const limit = Math.min(
    parseInt(url.searchParams.get("limit") || "100", 10) || 100,
    500,
  );
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;

  const where: any = { merchantApiKeyId: { not: null } };
  if (platform && platform !== "ALL") where.platform = platform;
  if (q) where.transactionId = { contains: q, mode: "insensitive" };

  // Webhook status is derived from webhookDelivered + webhookAttempts +
  // webhookResponseCode. We can't fully express this in Prisma `where`, so
  // we filter in JS after fetch when a specific status is requested.
  const rows = await db.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
    include: {
      device: { select: { deviceName: true } },
      merchantApiKey: { select: { label: true, keyPreview: true, webhookUrl: true } },
    },
  });

  const total = await db.transaction.count({ where });

  const enriched = rows.map((r) => ({
    id: r.id,
    transactionId: r.transactionId,
    platform: r.platform,
    transactionType: r.transactionType,
    senderNumber: r.senderNumber,
    netAmount: r.netAmount,
    grossAmount: r.grossAmount,
    status: r.status,
    createdAt: r.createdAt,
    deviceName: r.device?.deviceName ?? null,
    merchantKey: r.merchantApiKey
      ? {
          label: r.merchantApiKey.label,
          keyPreview: r.merchantApiKey.keyPreview,
          webhookUrl: r.merchantApiKey.webhookUrl,
        }
      : null,
    webhook: {
      delivered: r.webhookDelivered,
      attempts: r.webhookAttempts,
      lastAttemptAt: r.webhookLastAttemptAt,
      responseCode: r.webhookResponseCode,
      // Derived delivery status for filtering + display
      deliveryStatus: deriveDeliveryStatus(r),
    },
  }));

  const filtered = status === "ALL"
    ? enriched
    : enriched.filter((r) => r.webhook.deliveryStatus === status);

  // Aggregate stats — computed over ALL matching rows (not just this page)
  const allMatching = await db.transaction.findMany({
    where,
    select: {
      webhookDelivered: true,
      webhookAttempts: true,
      webhookResponseCode: true,
    },
  });
  const delivered = allMatching.filter((t) => t.webhookDelivered).length;
  const failed = allMatching.filter(
    (t) => !t.webhookDelivered && t.webhookAttempts > 0,
  ).length;
  const pending = allMatching.filter(
    (t) => !t.webhookDelivered && t.webhookAttempts === 0,
  ).length;
  const totalAttempts = allMatching.reduce((s, t) => s + t.webhookAttempts, 0);
  const successRate = allMatching.length > 0
    ? (delivered / allMatching.length) * 100
    : 0;

  return NextResponse.json({
    total,
    limit,
    offset,
    rows: filtered,
    stats: {
      total: allMatching.length,
      delivered,
      failed,
      pending,
      totalAttempts,
      successRate: Math.round(successRate * 100) / 100,
    },
  });
}

function deriveDeliveryStatus(t: {
  webhookDelivered: boolean;
  webhookAttempts: number;
  webhookResponseCode: number | null;
}): "delivered" | "failed" | "pending" {
  if (t.webhookDelivered) return "delivered";
  if (t.webhookAttempts > 0) return "failed";
  return "pending";
}
