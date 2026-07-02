import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/keys/[id]/usage
 *
 * Per-key usage analytics for the API Keys "View usage" sheet.
 *
 * Returns:
 *   stats: {
 *     totalRequests:        number (cached counter on MerchantApiKey)
 *     lastUsedAt:           ISO | null
 *     successCount24h:      number (audit events with severity info/success
 *                            in the last 24h targeting this key)
 *     failureCount24h:      number (audit events with severity warning/error
 *                            in the last 24h targeting this key)
 *     successRate:          number 0..1 (null when no events)
 *   }
 *   daily: [{ date: "YYYY-MM-DD", count: number }]   last 14 days
 *   endpointBreakdown: [{ action: string, count: number }]   top 5 actions
 *   recent: [AuditEvent]   last 10 events for this key
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const key = await db.merchantApiKey.findUnique({
    where: { id },
    select: {
      id: true,
      label: true,
      keyPrefix: true,
      keyPreview: true,
      isActive: true,
      totalRequests: true,
      lastUsedAt: true,
    },
  });
  if (!key) {
    return NextResponse.json({ error: "Key not found." }, { status: 404 });
  }

  const now = new Date();
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const last14d = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
  // Reset to start of day for the 14-day window so the chart buckets align.
  last14d.setHours(0, 0, 0, 0);

  const target = { targetType: "api_key", targetId: key.id };

  const [
    recentRows,
    last24hRows,
    byActionAgg,
    last14dRows,
  ] = await Promise.all([
    db.auditEvent.findMany({
      where: target,
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.auditEvent.findMany({
      where: { ...target, createdAt: { gte: last24h } },
      select: { severity: true, action: true },
    }),
    db.auditEvent.groupBy({
      by: ["action"],
      where: target,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 5,
    }),
    db.auditEvent.findMany({
      where: { ...target, createdAt: { gte: last14d } },
      select: { createdAt: true },
    }),
  ]);

  // 24h success/failure split — info/success = success; warning/error = failure.
  let successCount24h = 0;
  let failureCount24h = 0;
  for (const r of last24hRows) {
    if (r.severity === "info" || r.severity === "success") successCount24h++;
    else failureCount24h++;
  }
  const total24h = successCount24h + failureCount24h;
  const successRate = total24h === 0 ? null : successCount24h / total24h;

  // Daily bucketing for the last 14 days. SQLite returns Dates; we floor each
  // to a "YYYY-MM-DD" key for stable chart x-axis labels.
  const dailyMap = new Map<string, number>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(last14d);
    d.setDate(d.getDate() + i);
    dailyMap.set(toDayKey(d), 0);
  }
  for (const r of last14dRows) {
    const k = toDayKey(r.createdAt);
    if (dailyMap.has(k)) dailyMap.set(k, (dailyMap.get(k) ?? 0) + 1);
  }
  const daily = Array.from(dailyMap.entries()).map(([date, count]) => ({
    date,
    count,
  }));

  const endpointBreakdown = byActionAgg.map((a) => ({
    action: a.action,
    count: a._count.id,
  }));

  return NextResponse.json({
    key: {
      id: key.id,
      label: key.label,
      keyPrefix: key.keyPrefix,
      keyPreview: key.keyPreview,
      isActive: key.isActive,
    },
    stats: {
      totalRequests: key.totalRequests,
      lastUsedAt: key.lastUsedAt ? key.lastUsedAt.toISOString() : null,
      successCount24h,
      failureCount24h,
      successRate,
    },
    daily,
    endpointBreakdown,
    recent: recentRows.map((e) => ({
      id: e.id,
      category: e.category,
      action: e.action,
      severity: e.severity,
      message: e.message,
      detail: e.detail ? safeParse(e.detail) : null,
      ipAddress: e.ipAddress,
      actorId: e.actorId,
      targetType: e.targetType,
      targetId: e.targetId,
      createdAt: e.createdAt.toISOString(),
    })),
  });
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
