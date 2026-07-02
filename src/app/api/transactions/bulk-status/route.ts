import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";
import { broadcast } from "@/lib/realtime";

/**
 * POST /api/transactions/bulk-status
 * Update the status of multiple transactions in a single call.
 *
 * Body:
 *  - ids: string[]   (transaction ids, max 200)
 *  - status: "PENDING" | "VERIFIED" | "FAILED" | "DISPUTED" | "REFUNDED"
 *
 * Returns:
 *  - updated: number of rows actually updated
 *  - skipped: number of ids that didn't match
 *  - ids: the ids that were updated
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const ids: unknown = body?.ids;
  const status: unknown = body?.status;

  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json(
      { error: "ids must be a non-empty array." },
      { status: 422 },
    );
  }
  if (ids.length > 200) {
    return NextResponse.json(
      { error: "Cannot update more than 200 transactions at once." },
      { status: 422 },
    );
  }
  const allowedStatuses = ["PENDING", "VERIFIED", "FAILED", "DISPUTED", "REFUNDED"];
  if (typeof status !== "string" || !allowedStatuses.includes(status)) {
    return NextResponse.json(
      { error: `status must be one of: ${allowedStatuses.join(", ")}` },
      { status: 422 },
    );
  }

  // Cast ids to strings (defensive)
  const stringIds = ids.map((id) => String(id));

  // Fetch the existing transactions so we can:
  //  1) Only update ones that exist
  //  2) Capture before/after for audit
  const existing = await db.transaction.findMany({
    where: { id: { in: stringIds } },
    select: {
      id: true,
      transactionId: true,
      platform: true,
      netAmount: true,
      status: true,
    },
  });

  if (existing.length === 0) {
    return NextResponse.json(
      { error: "No matching transactions found." },
      { status: 404 },
    );
  }

  const existingIds = existing.map((t) => t.id);
  const result = await db.transaction.updateMany({
    where: { id: { in: existingIds } },
    data: { status },
  });

  // Broadcast updates for each affected transaction so connected clients
  // see the change in realtime. We fetch the updated rows so the payload
  // matches the realtime-store TransactionRow shape.
  const updatedRows = await db.transaction.findMany({
    where: { id: { in: existingIds } },
    include: { device: { select: { deviceName: true } } },
  });

  await Promise.all(
    updatedRows.map((t) =>
      broadcast({
        type: "transaction:update",
        payload: {
          ...t,
          logs: t.logs ? JSON.parse(t.logs) : [],
          deviceName: t.device?.deviceName ?? null,
          device: undefined,
        },
      }).catch(() => {}),
    ),
  );

  // Record a single audit event summarizing the bulk update
  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "transaction",
    action: "transaction.bulk_status_update",
    severity: status === "FAILED" || status === "DISPUTED" ? "warning" : "success",
    message: `Bulk update: ${result.count} transaction${result.count === 1 ? "" : "s"} marked ${status} by ${admin.email}.`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin.id,
    targetType: "transaction",
    targetId: existingIds[0],
    detail: {
      count: result.count,
      status,
      ids: existingIds,
      transactionIds: existing.map((t) => t.transactionId),
      previousStatuses: existing.map((t) => ({ id: t.id, from: t.status })),
    },
  }).catch(() => {});

  return NextResponse.json({
    updated: result.count,
    skipped: stringIds.length - existingIds.length,
    ids: existingIds,
    status,
  });
}
