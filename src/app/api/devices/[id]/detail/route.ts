import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/devices/[id]/detail
 * Returns a single device with:
 *  - recent transactions (latest 20)
 *  - heartbeat events (derived from audit events for this device, last 50)
 *  - summary stats (total txns, total volume, first seen, last active)
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const device = await db.device.findUnique({ where: { id } });
  if (!device) {
    return NextResponse.json({ error: "Device not found." }, { status: 404 });
  }

  // Recent transactions for this device (latest 20)
  const recentTxns = await db.transaction.findMany({
    where: { deviceId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      platform: true,
      transactionType: true,
      senderNumber: true,
      grossAmount: true,
      cashoutCharge: true,
      netAmount: true,
      transactionId: true,
      status: true,
      captureMethod: true,
      createdAt: true,
      webhookDelivered: true,
    },
  });

  // Summary stats
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const last7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [totalTxns, todayTxns, last7dTxns, totalVolumeAgg, last7dVolumeAgg] =
    await Promise.all([
      db.transaction.count({ where: { deviceId: id } }),
      db.transaction.count({
        where: { deviceId: id, createdAt: { gte: startOfToday } },
      }),
      db.transaction.count({
        where: { deviceId: id, createdAt: { gte: last7d } },
      }),
      db.transaction.aggregate({
        where: { deviceId: id, status: "VERIFIED" },
        _sum: { netAmount: true },
      }),
      db.transaction.aggregate({
        where: { deviceId: id, createdAt: { gte: last7d } },
        _sum: { netAmount: true },
      }),
    ]);

  // Heartbeat history — derive from audit events targeting this device.
  // Each "device.heartbeat" event represents a heartbeat ping.
  const heartbeatEvents = await db.auditEvent.findMany({
    where: {
      targetType: "device",
      targetId: id,
      action: { contains: "heartbeat", mode: "insensitive" },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { createdAt: true, action: true, severity: true },
  });

  // Build a 24-point hourly heartbeat series for the last 24h
  const now = new Date();
  const buckets: { hour: string; count: number }[] = [];
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    buckets.push({
      hour: d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      count: 0,
    });
  }
  const bucketStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  for (const e of heartbeatEvents) {
    if (new Date(e.createdAt) < bucketStart) continue;
    const d = new Date(e.createdAt);
    d.setMinutes(0, 0, 0);
    const label = d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const bucket = buckets.find((b) => b.hour === label);
    if (bucket) bucket.count++;
  }

  // Also include the device's own heartbeat pings (simulated) — derive from
  // the lastHeartbeatAt field by checking consecutive intervals. Since we
  // don't have a dedicated heartbeat log, we synthesize a point at
  // lastHeartbeatAt if it's within 24h.
  if (device.lastHeartbeatAt) {
    const lh = new Date(device.lastHeartbeatAt);
    if (lh >= bucketStart) {
      const d = new Date(lh);
      d.setMinutes(0, 0, 0);
      const label = d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const bucket = buckets.find((b) => b.hour === label);
      if (bucket && bucket.count === 0) bucket.count = 1;
    }
  }

  return NextResponse.json({
    device: {
      id: device.id,
      deviceName: device.deviceName,
      deviceModel: device.deviceModel,
      androidVersion: device.androidVersion,
      appVersion: device.appVersion,
      ipAddress: device.ipAddress,
      isPaired: device.isPaired,
      isActive: device.isActive,
      status: device.status,
      lastHeartbeatAt: device.lastHeartbeatAt,
      heartbeatIntervalSeconds: device.heartbeatIntervalSeconds,
      consecutiveMissedHeartbeats: device.consecutiveMissedHeartbeats,
      registeredAt: device.registeredAt,
      pairedAt: device.pairedAt,
    },
    summary: {
      totalTxns,
      todayTxns,
      last7dTxns,
      totalVolume: Math.round((totalVolumeAgg._sum.netAmount ?? 0) * 100) / 100,
      last7dVolume:
        Math.round((last7dVolumeAgg._sum.netAmount ?? 0) * 100) / 100,
    },
    recentTxns,
    heartbeatSeries: buckets,
    heartbeatEvents: heartbeatEvents.slice(0, 10).map((e) => ({
      createdAt: e.createdAt,
      action: e.action,
      severity: e.severity,
    })),
  });
}
