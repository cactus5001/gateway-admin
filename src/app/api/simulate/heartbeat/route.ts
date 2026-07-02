import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { broadcast } from "@/lib/realtime";

/**
 * POST /api/simulate/heartbeat
 * Admin-only. Sends a heartbeat for a specific device (simulates the
 * Android app's 30-second heartbeat). Useful for demoing ACTIVE status.
 *
 * Body: { deviceId: string }
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const body = await req.json().catch(() => ({}));
  const deviceId = String(body?.deviceId || "");

  const device = await db.device.findUnique({ where: { id: deviceId } });
  if (!device) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }

  const updated = await db.device.update({
    where: { id: deviceId },
    data: {
      lastHeartbeatAt: new Date(),
      consecutiveMissedHeartbeats: 0,
      isActive: true,
      status: device.status === "COMPROMISED" ? "COMPROMISED" : "ACTIVE",
    },
  });

  await broadcast({ type: "device:update", payload: updated });

  return NextResponse.json({ status: "success", device: updated });
}
