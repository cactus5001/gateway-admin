import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSupremeAdmin } from "@/lib/supreme-auth";

/**
 * GET /api/supreme/stats
 *
 * Platform-wide aggregate metrics for the Supreme Overview view.
 * Returns counts + sums across ALL tenants.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireSupremeAdmin(req);
  if (response) return response;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6); // last 7d inclusive

  const [
    totalTenants,
    activeTenants,
    suspendedTenants,
    platformVolumeAgg,
    activeDevices,
    txnsToday,
    newTenantsThisWeek,
  ] = await Promise.all([
    db.tenant.count(),
    db.tenant.count({ where: { isActive: true, isSuspended: false } }),
    db.tenant.count({ where: { isSuspended: true } }),
    db.transaction.aggregate({ _sum: { netAmount: true } }),
    db.device.count({ where: { isActive: true } }),
    db.transaction.count({ where: { createdAt: { gte: startOfToday } } }),
    db.tenant.count({ where: { createdAt: { gte: startOfWeek } } }),
  ]);

  const platformVolume = platformVolumeAgg._sum.netAmount ?? 0;

  return NextResponse.json({
    totalTenants,
    activeTenants,
    suspendedTenants,
    platformVolume,
    activeDevices,
    txnsToday,
    newTenantsThisWeek,
    generatedAt: now.toISOString(),
  });
}
