import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { generatePairingToken, sha256 } from "@/lib/crypto";
import { getGatewayBaseUrl } from "@/lib/gateway-url";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * GET /api/devices — list all devices with today's txn count
 * POST /api/devices — create a new device + return QR payload
 */
export async function GET() {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const devices = await db.device.findMany({
    orderBy: { registeredAt: "desc" },
  });

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const withCounts = await Promise.all(
    devices.map(async (d) => {
      const todayTxnCount = await db.transaction.count({
        where: { deviceId: d.id, createdAt: { gte: startOfDay } },
      });
      return { ...d, todayTxnCount };
    }),
  );

  return NextResponse.json({ devices: withCounts });
}

export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const deviceName = String(body?.deviceName || "").trim();
  if (!deviceName) {
    return NextResponse.json({ error: "Device name is required." }, { status: 422 });
  }

  const pairingToken = generatePairingToken();
  const device = await db.device.create({
    data: {
      deviceName,
      deviceModel: body?.deviceModel || null,
      androidVersion: body?.androidVersion || null,
      pairingToken,
      pairingTokenHash: sha256(pairingToken),
      status: "PENDING",
    },
  });

  const baseUrl = getGatewayBaseUrl(req);

  // QR payload — what the mobile app expects
  const qrPayload = {
    gateway_url: baseUrl,
    pairing_token: pairingToken,
    device_id: device.id,
    device_name: deviceName,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  };

  await broadcast({
    type: "device:new",
    payload: { ...device, todayTxnCount: 0 },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "device",
    action: "device.registered",
    severity: "info",
    message: `Device "${deviceName}" registered (status PENDING)`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "device",
    targetId: device.id,
    detail: { deviceName, deviceModel: device.deviceModel || null },
  });

  return NextResponse.json({
    device,
    qrPayload,
    expiresInSeconds: 600,
  });
}
