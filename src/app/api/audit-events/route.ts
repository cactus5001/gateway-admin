import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

// Force-recompile marker (db.ts was updated to invalidate stale Prisma client cache)

/**
 * GET /api/audit-events
 * Query params: category, severity, action, actorId, targetType, q (message
 *               search), from (ISO), to (ISO), limit, offset
 *
 * Returns a paginated, filterable list of audit events for the Activity Log
 * view. Also returns aggregate counts by category, by severity, and the top 8
 * actions by count (for the Action filter dropdown).
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const category = url.searchParams.get("category");
  const severity = url.searchParams.get("severity");
  const action = url.searchParams.get("action");
  const actorId = url.searchParams.get("actorId");
  const targetType = url.searchParams.get("targetType");
  const q = url.searchParams.get("q");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const limit = Math.min(
    parseInt(url.searchParams.get("limit") || "100", 10) || 100,
    500,
  );
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;

  const where: any = {};
  if (category && category !== "ALL") where.category = category;
  if (severity && severity !== "ALL") where.severity = severity;
  if (action) where.action = { contains: action, mode: "insensitive" };
  if (actorId) where.actorId = actorId;
  // Mirror the actorId pattern — exact match on targetType.
  if (targetType && targetType !== "ALL") where.targetType = targetType;
  if (q) where.message = { contains: q, mode: "insensitive" };
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const [rows, total, byCategory, bySeverity, byAction] = await Promise.all([
    db.auditEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.auditEvent.count({ where }),
    // Aggregate counts by category (always over all events, not filtered)
    // Prisma 6.x: use a concrete field (`id`) instead of `_all` in groupBy.
    db.auditEvent.groupBy({
      by: ["category"],
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }),
    db.auditEvent.groupBy({
      by: ["severity"],
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }),
    db.auditEvent.groupBy({
      by: ["action"],
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 8,
    }),
  ]);

  const categoryCounts: Record<string, number> = {};
  for (const c of byCategory) categoryCounts[c.category] = c._count.id;
  const severityCounts: Record<string, number> = {};
  for (const s of bySeverity) severityCounts[s.severity] = s._count.id;
  // Top 8 actions by count — feeds the Action filter dropdown in the UI.
  const actionCounts: Record<string, number> = {};
  for (const a of byAction) actionCounts[a.action] = a._count.id;

  return NextResponse.json({
    total,
    limit,
    offset,
    rows: rows.map((r) => ({
      ...r,
      detail: r.detail ? safeParse(r.detail) : null,
    })),
    aggregates: {
      byCategory: categoryCounts,
      bySeverity: severityCounts,
      byAction: actionCounts,
    },
  });
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
