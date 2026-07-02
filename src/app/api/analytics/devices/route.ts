import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/analytics/devices?range=7d|30d|90d
 *
 * Device performance analytics for the Insights view.
 *
 * Returns:
 *  - performanceByDevice:   { deviceId, deviceName, txnCount, volume,
 *                             successRate, lastActiveAt, avgHeartbeatInterval }[]
 *  - heartbeatReliability:  { deviceId, deviceName, expectedBeats, actualBeats,
 *                             reliabilityPct }[]
 *  - captureMethodSplit:    { sms: number, notification: number }
 *  - deviceActivityTimeline:{ date, activeCount, pairedCount }[]
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "7d";

  const rangeMs =
    range === "90d"
    ? 90 * 24 * 60 * 60 * 1000
    : range === "30d"
      ? 30 * 24 * 60 * 60 * 1000
      : 7 * 24 * 60 * 60 * 1000;

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeMs);
  const rangeSec = rangeMs / 1000;

  // All devices (paired + unpaired). Performance is computed only for paired.
  const devices = await db.device.findMany({
    select: {
      id: true,
      deviceName: true,
      isPaired: true,
      isActive: true,
      lastHeartbeatAt: true,
      heartbeatIntervalSeconds: true,
      registeredAt: true,
      pairedAt: true,
      status: true,
    },
  });

  // Pull all transactions in the range, including deviceId for grouping
  const txns = await db.transaction.findMany({
    where: { createdAt: { gte: rangeStart }, deviceId: { not: null } },
    select: {
      deviceId: true,
      status: true,
      netAmount: true,
      captureMethod: true,
      createdAt: true,
    },
  });

  /* ---------- captureMethodSplit ---------- */
  let smsCount = 0;
  let notifCount = 0;
  for (const t of txns) {
    if (t.captureMethod === "SMS") smsCount += 1;
    else if (t.captureMethod === "NOTIFICATION") notifCount += 1;
  }
  const captureMethodSplit = { sms: smsCount, notification: notifCount };

  /* ---------- performanceByDevice ---------- */
  const perDevice = new Map<
    string,
    { count: number; volume: number; verified: number; lastActiveAt: Date | null }
  >();
  for (const t of txns) {
    if (!t.deviceId) continue;
    const e =
      perDevice.get(t.deviceId) ?? {
        count: 0,
        volume: 0,
        verified: 0,
        lastActiveAt: null,
      };
    e.count += 1;
    e.volume += t.netAmount;
    if (t.status === "VERIFIED") e.verified += 1;
    if (!e.lastActiveAt || t.createdAt > e.lastActiveAt) {
      e.lastActiveAt = t.createdAt;
    }
    perDevice.set(t.deviceId, e);
  }

  // Pull heartbeat audit events for actualBeats + avgHeartbeatInterval.
  // We look at any audit event whose action contains "heartbeat" within the
  // range, grouped per device.
  const heartbeatEvents = await db.auditEvent.findMany({
    where: {
      action: { contains: "heartbeat", mode: "insensitive" },
      targetType: "device",
      createdAt: { gte: rangeStart },
    },
    select: { targetId: true, createdAt: true },
  });

  // Group heartbeats per device, sorted ascending for interval calc.
  const beatsByDevice = new Map<string, Date[]>();
  for (const ev of heartbeatEvents) {
    if (!ev.targetId) continue;
    const arr = beatsByDevice.get(ev.targetId) ?? [];
    arr.push(ev.createdAt);
    beatsByDevice.set(ev.targetId, arr);
  }
  for (const arr of beatsByDevice.values()) {
    arr.sort((a, b) => a.getTime() - b.getTime());
  }

  const performanceByDevice = devices
    .filter((d) => d.isPaired || perDevice.has(d.id))
    .map((d) => {
      const e = perDevice.get(d.id) ?? {
        count: 0,
        volume: 0,
        verified: 0,
        lastActiveAt: null,
      };
      const successRate =
        e.count > 0 ? Math.round((e.verified / e.count) * 10000) / 100 : 0;

      // Average heartbeat interval derived from observed audit events.
      const beats = beatsByDevice.get(d.id) ?? [];
      let avgHeartbeatInterval = 0;
      if (beats.length >= 2) {
        let sum = 0;
        for (let i = 1; i < beats.length; i++) {
          sum += beats[i].getTime() - beats[i - 1].getTime();
        }
        avgHeartbeatInterval =
          Math.round((sum / (beats.length - 1) / 1000) * 10) / 10;
      } else if (d.heartbeatIntervalSeconds) {
        avgHeartbeatInterval = d.heartbeatIntervalSeconds;
      }

      return {
        deviceId: d.id,
        deviceName: d.deviceName,
        txnCount: e.count,
        volume: Math.round(e.volume * 100) / 100,
        successRate,
        lastActiveAt: e.lastActiveAt
          ? e.lastActiveAt.toISOString()
          : d.lastHeartbeatAt
            ? d.lastHeartbeatAt.toISOString()
            : null,
        avgHeartbeatInterval,
      };
    })
    .sort((a, b) => b.txnCount - a.txnCount);

  /* ---------- heartbeatReliability ---------- */
  // For each paired device:
  //   expectedBeats = floor(rangeSec / heartbeatIntervalSeconds)
  //   actualBeats   = audit events observed, OR a heuristic derived from
  //                  the device's lastHeartbeatAt (since real per-heartbeat
  //                  audit logging is rare in this sandbox).
  //   reliabilityPct = min(100, (actual / expected) * 100)
  const heartbeatReliability = devices
    .filter((d) => d.isPaired)
    .map((d) => {
      const interval = d.heartbeatIntervalSeconds || 30;
      const expectedBeats = Math.max(1, Math.floor(rangeSec / interval));

      const observed = beatsByDevice.get(d.id)?.length ?? 0;
      let actualBeats = observed;
      if (observed === 0 && d.lastHeartbeatAt) {
        // Heuristic fallback — if the device has heartbeated at all and is
        // currently active, give it credit for full uptime. Otherwise, prorate
        // by the time since the device's first heartbeat in the range.
        const lh = d.lastHeartbeatAt;
        const startBound = d.pairedAt
          ? new Date(Math.max(d.pairedAt.getTime(), rangeStart.getTime()))
          : rangeStart;
        const endBound = lh > rangeStart ? lh : null;
        if (endBound) {
          const observedSec =
            (endBound.getTime() - startBound.getTime()) / 1000;
          actualBeats = Math.max(1, Math.floor(observedSec / interval));
        }
      }
      const reliabilityPct =
        expectedBeats > 0
          ? Math.min(100, Math.round((actualBeats / expectedBeats) * 10000) / 100)
          : 0;
      return {
        deviceId: d.id,
        deviceName: d.deviceName,
        expectedBeats,
        actualBeats,
        reliabilityPct,
      };
    })
    .sort((a, b) => b.reliabilityPct - a.reliabilityPct);

  /* ---------- deviceActivityTimeline ---------- */
  // Active vs paired device counts over time, bucketed by day.
  const dayKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const dayLabel = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const dayCount = Math.max(1, Math.ceil(rangeMs / (24 * 60 * 60 * 1000)));
  const dayBuckets: {
    key: string;
    label: string;
    start: Date;
    activeCount: number;
    pairedCount: number;
  }[] = [];
  for (let i = dayCount - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    d.setHours(0, 0, 0, 0);
    dayBuckets.push({
      key: dayKey(d),
      label: dayLabel(d),
      start: d,
      activeCount: 0,
      pairedCount: 0,
    });
  }

  // A device is "paired" on a given day if pairedAt <= end-of-that-day
  // AND (no pairedAt OR registered before that day's end).
  // A device is "active" on a given day if it had any heartbeat event or
  // transaction on that day (or was paired that day).
  for (const b of dayBuckets) {
    const dayEnd = new Date(b.start);
    dayEnd.setDate(dayEnd.getDate() + 1);
    for (const d of devices) {
      const pairedAt = d.pairedAt ?? null;
      const isPairedOnDay = pairedAt ? pairedAt < dayEnd : false;
      if (isPairedOnDay) b.pairedCount += 1;
    }
  }

  // Active count — derive from transactions + heartbeat events per day
  // (a device is "active" if it produced any transaction OR heartbeat
  // audit event on that day, OR was newly paired that day).
  const txnsByDay = new Map<string, Set<string>>();
  for (const t of txns) {
    if (!t.deviceId) continue;
    const d = new Date(t.createdAt);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    const set = txnsByDay.get(k) ?? new Set<string>();
    set.add(t.deviceId);
    txnsByDay.set(k, set);
  }
  const beatsByDay = new Map<string, Set<string>>();
  for (const ev of heartbeatEvents) {
    if (!ev.targetId) continue;
    const d = new Date(ev.createdAt);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    const set = beatsByDay.get(k) ?? new Set<string>();
    set.add(ev.targetId);
    beatsByDay.set(k, set);
  }
  // Pairing events per day
  const pairingEvents = await db.auditEvent.findMany({
    where: {
      action: "device.paired",
      targetType: "device",
      createdAt: { gte: rangeStart },
    },
    select: { targetId: true, createdAt: true },
  });
  const pairsByDay = new Map<string, Set<string>>();
  for (const ev of pairingEvents) {
    if (!ev.targetId) continue;
    const d = new Date(ev.createdAt);
    d.setHours(0, 0, 0, 0);
    const k = dayKey(d);
    const set = pairsByDay.get(k) ?? new Set<string>();
    set.add(ev.targetId);
    pairsByDay.set(k, set);
  }

  for (const b of dayBuckets) {
    const txSet = txnsByDay.get(b.key) ?? new Set<string>();
    const beatSet = beatsByDay.get(b.key) ?? new Set<string>();
    const pairSet = pairsByDay.get(b.key) ?? new Set<string>();
    const active = new Set<string>([...txSet, ...beatSet, ...pairSet]);
    b.activeCount = active.size;
  }

  const deviceActivityTimeline = dayBuckets.map((b) => ({
    date: b.label,
    activeCount: b.activeCount,
    pairedCount: b.pairedCount,
  }));

  return NextResponse.json({
    range,
    performanceByDevice,
    heartbeatReliability,
    captureMethodSplit,
    deviceActivityTimeline,
  });
}
