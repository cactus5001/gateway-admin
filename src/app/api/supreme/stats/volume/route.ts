import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSupremeAdmin } from "@/lib/supreme-auth";

/**
 * GET /api/supreme/stats/volume
 *
 * 7-day platform-wide transaction volume, broken out per-tenant.
 * Returns the top-5 tenants by total volume as named series, plus an
 * "Other" bucket for the rest. Used by the Supreme Overview area chart.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireSupremeAdmin(req);
  if (response) return response;

  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - 6);
  start.setHours(0, 0, 0, 0);

  // Fetch every transaction in the window with its tenantId (if any).
  const rows = await db.transaction.findMany({
    where: { createdAt: { gte: start } },
    select: {
      netAmount: true,
      createdAt: true,
      tenantId: true,
    },
  });

  // Build day buckets (YYYY-MM-DD) for the last 7 days.
  const days: { date: string; label: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    days.push({ date: key, label });
  }

  // Aggregate per-tenant totals to find the top 5.
  const tenantTotals = new Map<string, number>();
  for (const r of rows) {
    const tid = r.tenantId || "__unassigned__";
    tenantTotals.set(tid, (tenantTotals.get(tid) ?? 0) + (r.netAmount || 0));
  }
  const ranked = [...tenantTotals.entries()].sort((a, b) => b[1] - a[1]);
  const topIds = ranked.slice(0, 5).map(([id]) => id);
  const otherIds = new Set(ranked.slice(5).map(([id]) => id));

  // Resolve tenant names for the top 5 (skip the unassigned bucket).
  const topTenantIds = topIds.filter((id) => id !== "__unassigned__");
  const tenants = topTenantIds.length
    ? await db.tenant.findMany({
        where: { id: { in: topTenantIds } },
        select: { id: true, businessName: true, businessSlug: true },
      })
    : [];
  const tenantName = new Map<string, string>();
  for (const t of tenants) {
    tenantName.set(t.id, t.businessName || t.businessSlug);
  }
  if (topIds.includes("__unassigned__")) {
    tenantName.set("__unassigned__", "Unassigned");
  }

  // Build the chart series: one entry per day, with one key per top tenant + Other.
  const seriesByDay = days.map((d) => {
    const entry: Record<string, number | string> = { date: d.date, label: d.label };
    for (const id of topIds) {
      entry[tenantName.get(id) || id] = 0;
    }
    entry["Other"] = 0;
    return entry;
  });

  const dayIndex = new Map(seriesByDay.map((s, i) => [s.date as string, i]));
  for (const r of rows) {
    const dayKey = r.createdAt.toISOString().slice(0, 10);
    const idx = dayIndex.get(dayKey);
    if (idx === undefined) continue;
    const tid = r.tenantId || "__unassigned__";
    const name = tenantName.get(tid) || tid;
    const entry = seriesByDay[idx];
    if (topIds.includes(tid)) {
      entry[name] = (entry[name] as number) + (r.netAmount || 0);
    } else {
      entry["Other"] = (entry["Other"] as number) + (r.netAmount || 0);
    }
  }

  return NextResponse.json({
    range: "7d",
    days: seriesByDay,
    topTenants: topIds.map((id) => ({
      id,
      name: tenantName.get(id) || id,
      total: tenantTotals.get(id) ?? 0,
    })),
    otherTotal: ranked
      .slice(5)
      .reduce((sum, [, v]) => sum + v, 0),
  });
}
