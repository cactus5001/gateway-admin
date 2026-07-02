import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { appendLog } from "@/lib/audit-log";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * PATCH /api/transactions/[id]/status
 * Body: { status: "VERIFIED" | "FAILED" | "DISPUTED" | "REFUNDED" | "PENDING" }
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const status = String(body?.status || "").toUpperCase();
  const valid = ["PENDING", "VERIFIED", "FAILED", "DISPUTED", "REFUNDED"];
  if (!valid.includes(status)) {
    return NextResponse.json(
      { error: `Invalid status. Must be one of: ${valid.join(", ")}` },
      { status: 422 },
    );
  }

  const existing = await db.transaction.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }

  const updated = await db.transaction.update({
    where: { id },
    data: {
      status,
      logs: appendLog(existing.logs, {
        at: new Date().toISOString(),
        event: `STATUS_CHANGE`,
        detail: `${existing.status} → ${status}`,
      }),
    },
    include: { device: { select: { deviceName: true } } },
  });

  await broadcast({
    type: "transaction:update",
    payload: {
      ...updated,
      logs: updated.logs ? JSON.parse(updated.logs) : [],
      deviceName: updated.device?.deviceName ?? null,
      device: undefined,
    },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "transaction",
    action: "transaction.status_changed",
    severity: status === "VERIFIED" ? "success" : status === "FAILED" || status === "DISPUTED" ? "warning" : "info",
    message: `Transaction ${existing.transactionId} status: ${existing.status} → ${status}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin.id,
    targetType: "transaction",
    targetId: id,
    detail: { from: existing.status, to: status, transactionId: existing.transactionId, amount: existing.netAmount },
  });

  return NextResponse.json({
    status: "success",
    transaction: {
      ...updated,
      logs: updated.logs ? JSON.parse(updated.logs) : [],
      deviceName: updated.device?.deviceName ?? null,
      device: undefined,
    },
  });
}
