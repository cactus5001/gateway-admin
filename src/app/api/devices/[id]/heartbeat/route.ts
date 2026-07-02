import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { broadcast } from "@/lib/realtime";

/**
 * PATCH /api/devices/[id]/heartbeat  (admin-side alias)
 * PATCH /api/v1/devices/[id]/heartbeat  (mobile client)
 * Body: { appVersion?, ip?, status? }
 * Updates last_heartbeat_at and resets missed-heartbeat counter.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const existing = await db.device.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }

  const ip = body?.ip || req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown";

  // Health: ACTIVE if last heartbeat < 45s, DEGRADED if < 3min, else INACTIVE
  const now = new Date();
  const updated = await db.device.update({
    where: { id },
    data: {
      lastHeartbeatAt: now,
      consecutiveMissedHeartbeats: 0,
      isActive: true,
      status: existing.status === "COMPROMISED" ? "COMPROMISED" : "ACTIVE",
      ipAddress: ip,
      appVersion: body?.appVersion || existing.appVersion,
    },
  });

  await broadcast({ type: "device:update", payload: updated });

  return NextResponse.json({
    status: "success",
    server_time: now.toISOString(),
    heartbeat_interval_seconds: updated.heartbeatIntervalSeconds,
  });
}
