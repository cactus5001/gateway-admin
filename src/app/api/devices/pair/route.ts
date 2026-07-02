import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/crypto";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/devices/pair
 * Mobile client calls this after scanning the QR. Validates the pairing
 * token, marks device as PAIRED + ACTIVE. Single-use token (invalidated).
 *
 * Body: { pairingToken, deviceId, deviceModel?, androidVersion?, appVersion? }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { pairingToken, deviceId, deviceModel, androidVersion, appVersion } = body;
    if (!pairingToken || !deviceId) {
      return NextResponse.json(
        { error: "pairingToken and deviceId are required." },
        { status: 422 },
      );
    }

    const device = await db.device.findUnique({ where: { id: deviceId } });
    if (!device) {
      return NextResponse.json({ error: "Device not found." }, { status: 404 });
    }
    if (device.isPaired) {
      return NextResponse.json(
        { error: "Pairing token already used." },
        { status: 409 },
      );
    }
    // Validate token hash
    const hash = sha256(String(pairingToken));
    if (hash !== device.pairingTokenHash) {
      // Mark as compromised after validation failure
      await db.device.update({
        where: { id: deviceId },
        data: { status: "COMPROMISED" },
      });
      await broadcast({
        type: "device:update",
        payload: { ...device, status: "COMPROMISED" },
      });
      return NextResponse.json(
        { error: "Invalid pairing token." },
        { status: 401 },
      );
    }

    const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown";

    const updated = await db.device.update({
      where: { id: deviceId },
      data: {
        isPaired: true,
        isActive: true,
        status: "ACTIVE",
        pairedAt: new Date(),
        lastHeartbeatAt: new Date(),
        ipAddress: ip,
        deviceModel: deviceModel || device.deviceModel,
        androidVersion: androidVersion || device.androidVersion,
        appVersion: appVersion || device.appVersion,
        // Invalidate the pairing token (single-use)
        pairingTokenHash: sha256(pairingToken + ":used:" + Date.now()),
      },
    });

    await broadcast({
      type: "device:paired",
      payload: { ...updated, todayTxnCount: 0 },
    });

    const meta = extractRequestMeta(req);
    await recordAuditEvent({
      category: "device",
      action: "device.paired",
      severity: "success",
      message: `Device "${updated.deviceName}" paired and is now ACTIVE`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: "system",
      targetType: "device",
      targetId: updated.id,
      detail: {
        deviceName: updated.deviceName,
        deviceModel: updated.deviceModel || null,
        appVersion: updated.appVersion || null,
        ipAddress: updated.ipAddress,
      },
    });

    return NextResponse.json({
      status: "success",
      device: updated,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Pairing failed." },
      { status: 500 },
    );
  }
}
