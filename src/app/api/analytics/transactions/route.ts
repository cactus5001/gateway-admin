import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/analytics/transactions?range=24h|7d|30d|90d
 *
 * Deep transaction analytics for the Insights view.
 *
 * Returns:
 *  - hourlyDistribution: { hour: 0-23, count, volume }[]
 *  - dailyTrend:         { date, count, volume, successRate }[]
 *  - typeDistribution:   { type, count, volume, avgAmount }[]
 *  - statusFlow:         { status, count, pct }[]
 *  - amountDistribution: { bucket, count }[]
 *       buckets: <100, 100-500, 500-1000, 1000-5000, 5000+
 *  - topSenders:         { senderNumber, count, volume, lastTxnAt }[] (top 10 by volume)
 *  - avgProcessingTime:  number (seconds, capture→verify)
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "24h";

  const rangeMs =
    range === "90d"
      ? 90 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? 30 * 24 * 60 * 60 * 1000
        : range === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeMs);

  // Fetch all transactions in the range (limited fields for speed)
  const txns = await db.transaction.findMany({
    where: { createdAt: { gte: rangeStart } },
    select: {
      id: true,
      transactionId: true,
      platform: true,
      transactionType: true,
      captureMethod: true,
      senderNumber: true,
      grossAmount: true,
      netAmount: true,
      status: true,
      parsedAt: true,
      createdAt: true,
      updatedAt: true,
      merchantApiKeyId: true,
    },
  });

  /* ---------- hourlyDistribution ---------- */
  const hourlyMap = new Map<number, { count: number; volume: number }>();
  for (let h = 0; h < 24; h++) hourlyMap.set(h, { count: 0, volume: 0 });
  for (const t of txns) {
    const h = new Date(t.createdAt).getHours();
    const e = hourlyMap.get(h)!;
    e.count += 1;
    e.volume += t.netAmount;
  }
  const hourlyDistribution = Array.from(hourlyMap.entries()).map(([hour, v]) => ({
    hour,
    count: v.count,
    volume: Math.round(v.volume * 100) / 100,
  }));

  /* ---------- dailyTrend ---------- */
  const dayKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const dayLabel = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const dailyMap = new Map<
    string,
    { date: string; label: string; count: number; volume: number; verified: number }
  >();

  const dayCount = Math.max(1, Math.ceil(rangeMs / (24 * 60 * 60 * 1000)));
  for (let i = dayCount - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    dailyMap.set(k, { date: k, label: dayLabel(d), count: 0, volume: 0, verified: 0 });
  }

  for (const t of txns) {
    const d = new Date(t.createdAt);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    const e = dailyMap.get(k);
    if (!e) continue;
    e.count += 1;
    e.volume += t.netAmount;
    if (t.status === "VERIFIED") e.verified += 1;
  }

  const dailyTrend = Array.from(dailyMap.values()).map((v) => ({
    date: v.label,
    count: v.count,
    volume: Math.round(v.volume * 100) / 100,
    successRate: v.count > 0 ? Math.round((v.verified / v.count) * 10000) / 100 : 0,
  }));

  /* ---------- typeDistribution ---------- */
  const typeMap = new Map<string, { count: number; volume: number }>();
  for (const t of txns) {
    const e = typeMap.get(t.transactionType) ?? { count: 0, volume: 0 };
    e.count += 1;
    e.volume += t.netAmount;
    typeMap.set(t.transactionType, e);
  }
  const typeOrder = ["CASH_IN", "PAYMENT", "SEND_MONEY", "CASH_OUT"];
  const typeDistribution = typeOrder
    .map((type) => {
      const e = typeMap.get(type) ?? { count: 0, volume: 0 };
      return {
        type,
        count: e.count,
        volume: Math.round(e.volume * 100) / 100,
        avgAmount:
          e.count > 0 ? Math.round((e.volume / e.count) * 100) / 100 : 0,
      };
    })
    .concat(
      Array.from(typeMap.entries())
        .filter(([type]) => !typeOrder.includes(type))
        .map(([type, e]) => ({
          type,
          count: e.count,
          volume: Math.round(e.volume * 100) / 100,
          avgAmount:
            e.count > 0 ? Math.round((e.volume / e.count) * 100) / 100 : 0,
        })),
    );

  /* ---------- statusFlow ---------- */
  const statusOrder = ["PENDING", "VERIFIED", "REFUNDED", "DISPUTED", "FAILED"];
  const statusCountMap = new Map<string, number>();
  for (const t of txns) {
    statusCountMap.set(t.status, (statusCountMap.get(t.status) ?? 0) + 1);
  }
  const totalTxns = txns.length;
  const statusFlow = statusOrder
    .map((status) => {
      const count = statusCountMap.get(status) ?? 0;
      return {
        status,
        count,
        pct: totalTxns > 0 ? Math.round((count / totalTxns) * 10000) / 100 : 0,
      };
    })
    .concat(
      Array.from(statusCountMap.entries())
        .filter(([s]) => !statusOrder.includes(s))
        .map(([status, count]) => ({
          status,
          count,
          pct: totalTxns > 0 ? Math.round((count / totalTxns) * 10000) / 100 : 0,
        })),
    );

  /* ---------- amountDistribution ---------- */
  const amountBuckets = [
    { bucket: "<100", min: 0, max: 100, count: 0 },
    { bucket: "100-500", min: 100, max: 500, count: 0 },
    { bucket: "500-1000", min: 500, max: 1000, count: 0 },
    { bucket: "1000-5000", min: 1000, max: 5000, count: 0 },
    { bucket: "5000+", min: 5000, max: Infinity, count: 0 },
  ];
  for (const t of txns) {
    const a = t.grossAmount;
    for (const b of amountBuckets) {
      if (a >= b.min && a < b.max) {
        b.count += 1;
        break;
      }
    }
  }
  const amountDistribution = amountBuckets.map(({ bucket, count }) => ({
    bucket,
    count,
  }));

  /* ---------- topSenders ---------- */
  const senderMap = new Map<
    string,
    { count: number; volume: number; lastTxnAt: Date }
  >();
  for (const t of txns) {
    const e = senderMap.get(t.senderNumber) ?? {
      count: 0,
      volume: 0,
      lastTxnAt: new Date(0),
    };
    e.count += 1;
    e.volume += t.netAmount;
    if (t.createdAt > e.lastTxnAt) e.lastTxnAt = t.createdAt;
    senderMap.set(t.senderNumber, e);
  }
  const topSenders = Array.from(senderMap.entries())
    .map(([senderNumber, e]) => ({
      senderNumber,
      count: e.count,
      volume: Math.round(e.volume * 100) / 100,
      lastTxnAt: e.lastTxnAt.toISOString(),
    }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 10);

  /* ---------- avgProcessingTime ----------
   * Average time from SMS capture (parsedAt) to verification, in seconds.
   * Source: audit events with action="transaction.status_changed" and
   * detail.to="VERIFIED" within the range, matched back to each
   * transaction's parsedAt to compute (verifiedAt - parsedAt).
   */
  const verifyEvents = await db.auditEvent.findMany({
    where: {
      action: "transaction.status_changed",
      createdAt: { gte: rangeStart },
      targetType: "transaction",
    },
    select: {
      targetId: true,
      detail: true,
      createdAt: true,
    },
  });

  const txnById = new Map(txns.map((t) => [t.id, t]));
  let processingSum = 0;
  let processingN = 0;
  for (const ev of verifyEvents) {
    let to: string | null = null;
    if (ev.detail) {
      try {
        const d = JSON.parse(ev.detail) as { to?: string };
        to = d.to ?? null;
      } catch {
        /* ignore malformed detail */
      }
    }
    if (to !== "VERIFIED") continue;
    const t = txnById.get(ev.targetId);
    if (!t) continue;
    const deltaSec = (ev.createdAt.getTime() - t.parsedAt.getTime()) / 1000;
    if (deltaSec >= 0 && deltaSec < 24 * 3600) {
      processingSum += deltaSec;
      processingN += 1;
    }
  }
  const avgProcessingTime =
    processingN > 0 ? Math.round((processingSum / processingN) * 100) / 100 : 0;

  return NextResponse.json({
    range,
    hourlyDistribution,
    dailyTrend,
    typeDistribution,
    statusFlow,
    amountDistribution,
    topSenders,
    avgProcessingTime,
  });
}
