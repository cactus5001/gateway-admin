import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { sha256, generatePairingToken } from "@/lib/crypto";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/simulate/device-pair
 * Admin-only. Simulates a mobile app scanning the QR and pairing.
 * Auto-pairs the oldest PENDING device. Useful for demo/testing.
 *
 * Body: { deviceId: string }
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const deviceId = String(body?.deviceId || "");

  const device = await db.device.findUnique({ where: { id: deviceId } });
  if (!device) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }
  if (device.isPaired) {
    return NextResponse.json({ error: "Device already paired." }, { status: 409 });
  }

  const updated = await db.device.update({
    where: { id: deviceId },
    data: {
      isPaired: true,
      isActive: true,
      status: "ACTIVE",
      pairedAt: new Date(),
      lastHeartbeatAt: new Date(),
      ipAddress: "192.168.1.142",
      deviceModel: device.deviceModel || "Samsung Galaxy A35",
      androidVersion: device.androidVersion || "14",
      appVersion: "1.0.3",
      pairingTokenHash: sha256(generatePairingToken() + ":simulated"),
    },
  });

  await broadcast({
    type: "device:paired",
    payload: { ...updated, todayTxnCount: 0 },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "device",
    action: "device.simulated_pair",
    severity: "info",
    message: `Simulated device pairing for "${updated.deviceName}"`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "device",
    targetId: updated.id,
    detail: {
      deviceName: updated.deviceName,
      deviceModel: updated.deviceModel || null,
      appVersion: updated.appVersion || null,
    },
  });

  return NextResponse.json({ status: "success", device: updated });
}
