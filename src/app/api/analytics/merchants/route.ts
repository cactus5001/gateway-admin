import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/analytics/merchants?range=7d|30d|90d
 *
 * Merchant analytics for the Insights view.
 *
 * Returns:
 *  - topMerchants:        { keyId, label, txnCount, volume, successRate, lastUsedAt }[]
 *                          top 10 keys by volume
 *  - merchantGrowth:      { date, newKeys, activeKeys }[]
 *  - webhookPerformance:  { totalAttempts, successCount, failCount,
 *                           avgResponseTime, successRate }
 *  - endpointUsage:       { endpoint, count, avgResponseTime }[]
 */

/** Map audit-event `action` → human-readable v1 endpoint label. */
const ACTION_TO_ENDPOINT: Record<string, string> = {
  "payment_intent.created": "POST /api/v1/payments/create",
  "payment_intent.verified": "POST /api/v1/payments/verify",
  "payment_intent.verification_failed": "POST /api/v1/payments/verify",
  "device.paired": "POST /api/v1/devices/pair",
  "device.heartbeat": "PATCH /api/v1/devices/:id/heartbeat",
};

export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "7d";

  const rangeMs =
    range === "90d"
      ? 90 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? 30 * 24 * 60 * 60 * 1000
        : 7 * 24 * 60 * 60 * 1000;

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeMs);

  // All API keys
  const keys = await db.merchantApiKey.findMany({
    select: {
      id: true,
      label: true,
      keyPrefix: true,
      keyPreview: true,
      createdAt: true,
      lastUsedAt: true,
      totalRequests: true,
      isActive: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // Pull all transactions in the range, including merchantApiKeyId
  const txns = await db.transaction.findMany({
    where: { createdAt: { gte: rangeStart }, merchantApiKeyId: { not: null } },
    select: {
      merchantApiKeyId: true,
      status: true,
      netAmount: true,
      grossAmount: true,
      createdAt: true,
      webhookDelivered: true,
      webhookAttempts: true,
    },
  });

  /* ---------- topMerchants ---------- */
  const perKey = new Map<
    string,
    {
      count: number;
      volume: number;
      verified: number;
      lastUsedAt: Date | null;
    }
  >();
  for (const t of txns) {
    if (!t.merchantApiKeyId) continue;
    const e =
      perKey.get(t.merchantApiKeyId) ?? {
        count: 0,
        volume: 0,
        verified: 0,
        lastUsedAt: null,
      };
    e.count += 1;
    e.volume += t.netAmount;
    if (t.status === "VERIFIED") e.verified += 1;
    if (!e.lastUsedAt || t.createdAt > e.lastUsedAt) {
      e.lastUsedAt = t.createdAt;
    }
    perKey.set(t.merchantApiKeyId, e);
  }

  const topMerchants = keys
    .map((k) => {
      const e = perKey.get(k.id) ?? {
        count: 0,
        volume: 0,
        verified: 0,
        lastUsedAt: null,
      };
      const lastUsedAt = e.lastUsedAt ?? k.lastUsedAt;
      return {
        keyId: k.id,
        label: k.label,
        txnCount: e.count,
        volume: Math.round(e.volume * 100) / 100,
        successRate:
          e.count > 0 ? Math.round((e.verified / e.count) * 10000) / 100 : 0,
        lastUsedAt: lastUsedAt ? lastUsedAt.toISOString() : null,
      };
    })
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 10);

  /* ---------- merchantGrowth ---------- */
  const dayKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const dayLabel = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const dayCount = Math.max(1, Math.ceil(rangeMs / (24 * 60 * 60 * 1000)));
  const dayBuckets: {
    key: string;
    label: string;
    start: Date;
    end: Date;
    newKeys: number;
    activeKeys: number;
  }[] = [];
  for (let i = dayCount - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    d.setHours(0, 0, 0, 0);
    const end = new Date(d);
    end.setDate(end.getDate() + 1);
    dayBuckets.push({
      key: dayKey(d),
      label: dayLabel(d),
      start: d,
      end,
      newKeys: 0,
      activeKeys: 0,
    });
  }

  // newKeys = keys whose createdAt falls on that day
  for (const k of keys) {
    const d = new Date(k.createdAt);
    d.setHours(0, 0, 0, 0);
    const bucket = dayBuckets.find((b) => b.key === dayKey(d));
    if (bucket) bucket.newKeys += 1;
  }

  // activeKeys = keys that produced a transaction on that day
  const txnsByDayByKey = new Map<string, Set<string>>();
  for (const t of txns) {
    if (!t.merchantApiKeyId) continue;
    const d = new Date(t.createdAt);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    const set = txnsByDayByKey.get(k) ?? new Set<string>();
    set.add(t.merchantApiKeyId);
    txnsByDayByKey.set(k, set);
  }
  for (const b of dayBuckets) {
    const set = txnsByDayByKey.get(b.key);
    b.activeKeys = set ? set.size : 0;
  }

  const merchantGrowth = dayBuckets.map((b) => ({
    date: b.label,
    newKeys: b.newKeys,
    activeKeys: b.activeKeys,
  }));

  /* ---------- webhookPerformance ---------- */
  // Aggregate from webhook.* audit events within the range.
  const webhookEvents = await db.auditEvent.findMany({
    where: {
      category: "webhook",
      createdAt: { gte: rangeStart },
    },
    select: {
      action: true,
      severity: true,
      detail: true,
    },
  });
  let totalAttempts = 0;
  let successCount = 0;
  let failCount = 0;
  let durationSum = 0;
  let durationN = 0;
  for (const ev of webhookEvents) {
    totalAttempts += 1;
    if (ev.action === "webhook.delivered" || ev.severity === "success") {
      successCount += 1;
    } else {
      failCount += 1;
    }
    if (ev.detail) {
      try {
        const d = JSON.parse(ev.detail) as { durationMs?: number };
        if (typeof d.durationMs === "number" && d.durationMs >= 0) {
          durationSum += d.durationMs;
          durationN += 1;
        }
      } catch {
        /* ignore */
      }
    }
  }
  // Also count transactions whose webhookAttempts > 0 but had no audit event
  // (legacy data) — those add to the totals too.
  for (const t of txns) {
    if (t.webhookAttempts > 0) {
      // We don't double-count if there's already an audit event for it,
      // but at the scale of this sandbox we err on the side of completeness.
      // (Skip this fallback to avoid double counting — audit events are
      // the canonical source.)
    }
  }
  const webhookPerformance = {
    totalAttempts,
    successCount,
    failCount,
    avgResponseTime: durationN > 0 ? Math.round(durationSum / durationN) : 0,
    successRate:
      totalAttempts > 0
        ? Math.round((successCount / totalAttempts) * 10000) / 100
        : 0,
  };

  /* ---------- endpointUsage ---------- */
  // Count audit events per action that maps to a v1 endpoint.
  const endpointEvents = await db.auditEvent.findMany({
    where: {
      createdAt: { gte: rangeStart },
      action: {
        in: Object.keys(ACTION_TO_ENDPOINT),
      },
    },
    select: { action: true, detail: true },
  });

  const endpointMap = new Map<
    string,
    { count: number; durationSum: number; durationN: number }
  >();
  for (const ev of endpointEvents) {
    const endpoint = ACTION_TO_ENDPOINT[ev.action];
    if (!endpoint) continue;
    const e =
      endpointMap.get(endpoint) ?? { count: 0, durationSum: 0, durationN: 0 };
    e.count += 1;
    if (ev.detail) {
      try {
        const d = JSON.parse(ev.detail) as { durationMs?: number };
        if (typeof d.durationMs === "number" && d.durationMs >= 0) {
          e.durationSum += d.durationMs;
          e.durationN += 1;
        }
      } catch {
        /* ignore */
      }
    }
    endpointMap.set(endpoint, e);
  }

  const endpointUsage = Array.from(endpointMap.entries())
    .map(([endpoint, e]) => ({
      endpoint,
      count: e.count,
      avgResponseTime:
        e.durationN > 0 ? Math.round(e.durationSum / e.durationN) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return NextResponse.json({
    range,
    topMerchants,
    merchantGrowth,
    webhookPerformance,
    endpointUsage,
  });
}
