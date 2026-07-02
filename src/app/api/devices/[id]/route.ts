import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * DELETE /api/devices/[id] — revoke/unregister a device
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const existing = await db.device.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }

  await db.device.delete({ where: { id } });
  await broadcast({
    type: "device:update",
    payload: { id, _deleted: true },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "device",
    action: "device.revoked",
    severity: "warning",
    message: `Device "${existing.deviceName}" revoked/deleted`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "device",
    targetId: id,
    detail: {
      deviceName: existing.deviceName,
      wasPaired: existing.isPaired,
      wasActive: existing.isActive,
      priorStatus: existing.status,
    },
  });

  return NextResponse.json({ status: "success" });
}

/**
 * PATCH /api/devices/[id] — update device active state / revoke access
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const existing = await db.device.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }

  const data: any = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  if (typeof body.isActive === "boolean") {
    data.isActive = body.isActive;
    data.status = body.isActive ? "ACTIVE" : "INACTIVE";
    changes.isActive = { from: existing.isActive, to: body.isActive };
    changes.status = { from: existing.status, to: body.isActive ? "ACTIVE" : "INACTIVE" };
  }
  if (typeof body.deviceName === "string") {
    data.deviceName = body.deviceName;
    changes.deviceName = { from: existing.deviceName, to: body.deviceName };
  }

  const updated = await db.device.update({ where: { id }, data });
  await broadcast({ type: "device:update", payload: updated });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "device",
    action: "device.updated",
    severity: "info",
    message: `Device "${updated.deviceName}" updated`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "device",
    targetId: id,
    detail: { changes },
  });

  return NextResponse.json({ status: "success", device: updated });
}
