import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/stats/overview
 * Returns aggregate metrics for the dashboard cards + chart series.
 * Query params: range=24h|7d|30d (default 24h)
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "24h";
  // Map range to a lookback window
  const rangeMs =
    range === "7d"
      ? 7 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? 30 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
  const rangeHours = range === "7d" ? 168 : range === "30d" ? 720 : 24;

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const rangeStart = new Date(now.getTime() - rangeMs);
  const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    allTxns,
    todayTxns,
    yesterdayTxns,
    last30dTxns,
    activeDevices,
    pairedDevices,
    typeBreakdown,
    statusBreakdown,
  ] = await Promise.all([
    db.transaction.findMany({
      where: { createdAt: { gte: rangeStart } },
      select: { platform: true, netAmount: true, createdAt: true, status: true, transactionType: true },
    }),
    db.transaction.count({ where: { createdAt: { gte: startOfToday } } }),
    db.transaction.count({
      where: { createdAt: { gte: startOfYesterday, lt: startOfToday } },
    }),
    db.transaction.count({
      where: {
        createdAt: { gte: last30d },
        status: "VERIFIED",
      },
    }),
    db.device.count({ where: { isActive: true, isPaired: true } }),
    db.device.count({ where: { isPaired: true } }),
    // Transaction type breakdown (selected range)
    db.transaction.groupBy({
      by: ["transactionType"],
      _count: { id: true },
      _sum: { netAmount: true },
      where: { createdAt: { gte: rangeStart } },
      orderBy: { _count: { id: "desc" } },
    }),
    // Status breakdown (selected range)
    db.transaction.groupBy({
      by: ["status"],
      _count: { id: true },
      where: { createdAt: { gte: rangeStart } },
      orderBy: { _count: { id: "desc" } },
    }),
  ]);

  const totalVolume = allTxns.reduce((s, t) => s + t.netAmount, 0);
  const todayVolume = allTxns
    .filter((t) => t.createdAt >= startOfToday)
    .reduce((s, t) => s + t.netAmount, 0);
  const yesterdayVolume = allTxns
    .filter((t) => t.createdAt >= startOfYesterday && t.createdAt < startOfToday)
    .reduce((s, t) => s + t.netAmount, 0);
  const volumeChangePct = yesterdayVolume > 0
    ? ((todayVolume - yesterdayVolume) / yesterdayVolume) * 100
    : todayVolume > 0 ? 100 : 0;

  const verifiedIn30d = last30dTxns;
  const total30d = await db.transaction.count({ where: { createdAt: { gte: last30d } } });
  const successRate = total30d > 0 ? (verifiedIn30d / total30d) * 100 : 0;

  // Chart series — bucket by hour (24h) or day (7d/30d), split by platform
  const useDailyBuckets = range !== "24h";
  const bucketCount = useDailyBuckets ? rangeHours / 24 : rangeHours;
  const buckets: Record<string, { bKash: number; Nagad: number }> = {};
  for (let i = bucketCount - 1; i >= 0; i--) {
    const d = new Date(
      now.getTime() - i * (useDailyBuckets ? 24 : 1) * 60 * 60 * 1000,
    );
    if (useDailyBuckets) {
      d.setHours(0, 0, 0, 0);
    } else {
      d.setMinutes(0, 0, 0);
    }
    const key = d.toISOString();
    buckets[key] = { bKash: 0, Nagad: 0 };
  }
  for (const t of allTxns) {
    const d = new Date(t.createdAt);
    if (useDailyBuckets) {
      d.setHours(0, 0, 0, 0);
    } else {
      d.setMinutes(0, 0, 0);
    }
    const key = d.toISOString();
    if (buckets[key]) {
      if (t.platform === "bKash") buckets[key].bKash += t.netAmount;
      else if (t.platform === "Nagad") buckets[key].Nagad += t.netAmount;
    }
  }
  const chartSeries = Object.entries(buckets).map(([iso, v]) => ({
    hour: useDailyBuckets
      ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })
      : new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
    bKash: Math.round(v.bKash * 100) / 100,
    Nagad: Math.round(v.Nagad * 100) / 100,
  }));

  // Platform breakdown for donut chart (selected range)
  const platformBreakdown = {
    bKash: {
      count: allTxns.filter((t) => t.platform === "bKash").length,
      volume: Math.round(
        allTxns.filter((t) => t.platform === "bKash").reduce((s, t) => s + t.netAmount, 0) * 100,
      ) / 100,
    },
    Nagad: {
      count: allTxns.filter((t) => t.platform === "Nagad").length,
      volume: Math.round(
        allTxns.filter((t) => t.platform === "Nagad").reduce((s, t) => s + t.netAmount, 0) * 100,
      ) / 100,
    },
  };

  // Transaction type breakdown (last 24h)
  const typeBreakdownData = typeBreakdown.map((t) => ({
    type: t.transactionType,
    count: t._count.id,
    volume: Math.round((t._sum.netAmount ?? 0) * 100) / 100,
  }));

  // Status breakdown (last 24h)
  const statusBreakdownData = statusBreakdown.map((s) => ({
    status: s.status,
    count: s._count.id,
  }));

  return NextResponse.json({
    range,
    totalVolume: Math.round(totalVolume * 100) / 100,
    todayVolume: Math.round(todayVolume * 100) / 100,
    volumeChangePct: Math.round(volumeChangePct * 100) / 100,
    todayTxns,
    yesterdayTxns,
    activeDevices,
    pairedDevices,
    successRate: Math.round(successRate * 100) / 100,
    chartSeries,
    platformBreakdown,
    typeBreakdown: typeBreakdownData,
    statusBreakdown: statusBreakdownData,
  });
}
