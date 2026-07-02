import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/stats/heatmap?range=7d
 * Returns transaction volume grouped by day-of-week and hour for a calendar heatmap.
 * Response: { cells: [{ day: 0-6, hour: 0-23, volume: number, count: number }] }
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "7d";

  // Map range to lookback window
  const rangeMs =
    range === "30d"
      ? 30 * 24 * 60 * 60 * 1000
      : range === "7d"
        ? 7 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeMs);

  // Fetch all transactions in the range
  const txns = await db.transaction.findMany({
    where: { createdAt: { gte: rangeStart } },
    select: { netAmount: true, createdAt: true },
  });

  // Aggregate by day-of-week (0=Sun … 6=Sat) and hour (0-23)
  // We'll use a Map keyed by "day-hour" for efficient grouping
  const cellMap = new Map<string, { volume: number; count: number }>();

  for (const t of txns) {
    const d = new Date(t.createdAt);
    const day = d.getDay(); // 0=Sun, 1=Mon, … 6=Sat
    const hour = d.getHours(); // 0-23
    const key = `${day}-${hour}`;

    const existing = cellMap.get(key);
    if (existing) {
      existing.volume += t.netAmount;
      existing.count += 1;
    } else {
      cellMap.set(key, { volume: t.netAmount, count: 1 });
    }
  }

  // Build the full 7×24 grid (all cells, even empty ones)
  const cells: Array<{ day: number; hour: number; volume: number; count: number }> = [];
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const key = `${day}-${hour}`;
      const cell = cellMap.get(key);
      cells.push({
        day,
        hour,
        volume: cell ? Math.round(cell.volume * 100) / 100 : 0,
        count: cell ? cell.count : 0,
      });
    }
  }

  return NextResponse.json({ cells });
}
