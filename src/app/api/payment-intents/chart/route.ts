import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/payment-intents/chart
 * Returns a 7-day series of intent counts + gross volume, split by status,
 * for the bar chart on the Payment Intents view.
 *
 * Response shape:
 * {
 *   series: [
 *     { date: "Jun 13", pending: 2, verified: 5, expired: 1, total: 8, volume: 4500 },
 *     ...
 *   ]
 * }
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  void req;

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const rows = await db.paymentIntent.findMany({
    where: { createdAt: { gte: sevenDaysAgo } },
    select: {
      createdAt: true,
      status: true,
      grossAmount: true,
      netAmount: true,
    },
  });

  // Bucket by day (last 7 days inclusive)
  const buckets: Record<string, { pending: number; verified: number; expired: number; cancelled: number; total: number; volume: number }> = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(sevenDaysAgo);
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().slice(0, 10);
    buckets[key] = { pending: 0, verified: 0, expired: 0, cancelled: 0, total: 0, volume: 0 };
  }

  for (const r of rows) {
    const d = new Date(r.createdAt);
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().slice(0, 10);
    if (!buckets[key]) continue;
    buckets[key].total += 1;
    buckets[key].volume += r.grossAmount;
    if (r.status === "PENDING") buckets[key].pending += 1;
    else if (r.status === "VERIFIED") buckets[key].verified += 1;
    else if (r.status === "EXPIRED") buckets[key].expired += 1;
    else if (r.status === "CANCELLED") buckets[key].cancelled += 1;
  }

  const series = Object.entries(buckets).map(([key, v]) => {
    const d = new Date(key);
    return {
      date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      iso: key,
      pending: v.pending,
      verified: v.verified,
      expired: v.expired,
      cancelled: v.cancelled,
      total: v.total,
      volume: Math.round(v.volume * 100) / 100,
    };
  });

  return NextResponse.json({ series });
}
