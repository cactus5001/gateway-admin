import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSupremeAdmin } from "@/lib/supreme-auth";

/**
 * GET /api/supreme/logs
 *
 * Query params:
 *   ?search=         — substring match on actor_label / action / description / ip
 *   ?actorType=      — SUPREME_ADMIN | TENANT_ADMIN | SYSTEM | API_KEY | MOBILE_CLIENT
 *   ?category=       — AUTH | TENANT_MGMT | TRANSACTION | DEVICE | API_KEY | SYSTEM
 *   ?outcome=        — success | failed
 *   ?tenantId=       — filter by target_tenant_id
 *   ?from=, ?to=     — ISO date range
 *   ?limit=, ?offset=
 *
 * Returns: { logs, total } — sorted by createdAt DESC.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireSupremeAdmin(req);
  if (response) return response;

  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const actorType = url.searchParams.get("actorType")?.trim() || "";
  const category = url.searchParams.get("category")?.trim() || "";
  const outcome = url.searchParams.get("outcome")?.trim().toLowerCase() || "";
  const tenantId = url.searchParams.get("tenantId")?.trim() || "";
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const limit = Math.min(
    parseInt(url.searchParams.get("limit") || "100", 10) || 100,
    500,
  );
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;

  const where: any = {};
  if (actorType && actorType !== "ALL") where.actorType = actorType;
  if (category && category !== "ALL") where.actionCategory = category;
  if (tenantId) where.targetTenantId = tenantId;
  if (outcome === "success") where.success = true;
  if (outcome === "failed") where.success = false;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  if (search) {
    where.OR = [
      { actorLabel: { contains: search, mode: "insensitive" } },
      { action: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { ipAddress: { contains: search, mode: "insensitive" } },
    ];
  }

  const [logs, total] = await Promise.all([
    db.systemAccessLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.systemAccessLog.count({ where }),
  ]);

  return NextResponse.json({
    logs: logs.map((l) => ({
      id: l.id,
      actorType: l.actorType,
      actorId: l.actorId,
      actorLabel: l.actorLabel,
      action: l.action,
      actionCategory: l.actionCategory,
      description: l.description,
      targetTenantId: l.targetTenantId,
      targetResourceType: l.targetResourceType,
      targetResourceId: l.targetResourceId,
      ipAddress: l.ipAddress,
      userAgent: l.userAgent,
      requestPath: l.requestPath,
      success: l.success,
      errorMessage: l.errorMessage,
      createdAt: l.createdAt,
    })),
    total,
    limit,
    offset,
  });
}
