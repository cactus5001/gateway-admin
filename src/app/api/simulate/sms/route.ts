import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { parseSms } from "@/lib/sms-parser";
import { appendLog } from "@/lib/audit-log";
import { broadcast } from "@/lib/realtime";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/simulate/sms
 * Admin-only. Simulates a device capturing an SMS/notification.
 * Parses the body, inserts a transaction (status VERIFIED, since the
 * gateway device captured it), and broadcasts a realtime event.
 *
 * Body: { body: string, senderAddress?: string, captureMethod?: "SMS"|"NOTIFICATION", deviceId?: string }
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const smsBody = String(body?.body || "");
  const senderAddress = String(body?.senderAddress || "");
  const captureMethod = body?.captureMethod === "NOTIFICATION" ? "NOTIFICATION" : "SMS";
  const deviceId = body?.deviceId ? String(body.deviceId) : null;

  if (!smsBody) {
    return NextResponse.json({ error: "body is required." }, { status: 422 });
  }

  const parsed = parseSms(smsBody, senderAddress, captureMethod);
  if ("reason" in parsed) {
    return NextResponse.json({
      status: "error",
      reason: parsed.reason,
      message: `Parse failed: ${parsed.reason}`,
      raw: parsed.raw,
    });
  }

  // Find or pick a device
  let device = null;
  if (deviceId) {
    device = await db.device.findUnique({ where: { id: deviceId } });
  }
  if (!device) {
    // pick the first paired device
    device = await db.device.findFirst({ where: { isPaired: true } });
  }
  if (!device) {
    return NextResponse.json({
      status: "error",
      reason: "NO_DEVICE",
      message: "No paired device available. Pair a device first or use the simulator's default device.",
    });
  }

  // UNIQUE constraint enforcement — reject duplicates (fraud prevention)
  const existing = await db.transaction.findUnique({
    where: { transactionId: parsed.transactionId },
  });
  if (existing) {
    return NextResponse.json({
      status: "error",
      reason: "DUPLICATE_TRANSACTION",
      message: `Transaction ID ${parsed.transactionId} already exists. Duplicate rejected (fraud prevention).`,
    });
  }

  const txn = await db.transaction.create({
    data: {
      platform: parsed.platform,
      transactionType: parsed.transactionType,
      captureMethod: parsed.captureMethod,
      senderNumber: parsed.senderNumber,
      grossAmount: parsed.grossAmount,
      cashoutCharge: parsed.cashoutCharge,
      netAmount: Math.round((parsed.grossAmount - parsed.cashoutCharge) * 100) / 100,
      transactionId: parsed.transactionId,
      rawSmsBody: parsed.rawSmsBody,
      rawNotificationBody: parsed.rawNotificationBody,
      parsedAt: new Date(),
      status: "VERIFIED", // captured by gateway device
      deviceId: device.id,
      logs: appendLog(null, {
        at: new Date().toISOString(),
        event: "CAPTURED",
        detail: `Captured via ${parsed.captureMethod} on device ${device.deviceName}`,
      }),
    },
    include: { device: { select: { deviceName: true } } },
  });

  const row = {
    ...txn,
    logs: txn.logs ? JSON.parse(txn.logs) : [],
    deviceName: txn.device?.deviceName ?? null,
    device: undefined,
  };

  await broadcast({ type: "transaction:new", payload: row });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "transaction",
    action: "transaction.simulated",
    severity: "info",
    message: `Simulated transaction captured: ${txn.platform} · ${txn.transactionId} · ৳${txn.netAmount}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "transaction",
    targetId: txn.id,
    detail: {
      platform: txn.platform,
      transactionId: txn.transactionId,
      amount: txn.netAmount,
      captureMethod: txn.captureMethod,
      deviceId: device.id,
      deviceName: device.deviceName,
    },
  });

  return NextResponse.json({
    status: "success",
    transaction: row,
    parsed,
  });
}
