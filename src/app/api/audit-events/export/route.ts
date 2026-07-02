import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/audit-events/export
 * Exports filtered audit events as a CSV download. Supports the same
 * query params as GET /api/audit-events (category, severity, action,
 * actorId, q, from, to) but returns up to 10,000 rows as CSV.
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
  const q = url.searchParams.get("q");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const where: any = {};
  if (category && category !== "ALL") where.category = category;
  if (severity && severity !== "ALL") where.severity = severity;
  if (action) where.action = { contains: action, mode: "insensitive" };
  if (actorId) where.actorId = actorId;
  if (q) where.message = { contains: q, mode: "insensitive" };
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const rows = await db.auditEvent.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10_000,
  });

  const headers = [
    "createdAt",
    "category",
    "action",
    "severity",
    "message",
    "actorId",
    "targetType",
    "targetId",
    "ipAddress",
    "userAgent",
    "detail",
  ];

  const escape = (v: unknown): string => {
    const s = v == null ? "" : String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const csvLines = [headers.join(",")];
  for (const r of rows) {
    csvLines.push(
      [
        r.createdAt.toISOString(),
        r.category,
        r.action,
        r.severity,
        r.message,
        r.actorId,
        r.targetType,
        r.targetId,
        r.ipAddress,
        r.userAgent,
        r.detail,
      ]
        .map(escape)
        .join(","),
    );
  }

  const csv = csvLines.join("\n");
  const filename = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
