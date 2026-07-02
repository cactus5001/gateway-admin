import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/transactions
 * Query params: platform, status, deviceId, sender, minAmount, maxAmount,
 *               from (ISO), to (ISO), q (txId search), limit, offset
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const platform = url.searchParams.get("platform");
  const status = url.searchParams.get("status");
  const deviceId = url.searchParams.get("deviceId");
  const sender = url.searchParams.get("sender");
  const minAmount = url.searchParams.get("minAmount");
  const maxAmount = url.searchParams.get("maxAmount");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const q = url.searchParams.get("q");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10) || 100, 500);
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;

  const where: any = {};
  if (platform && platform !== "ALL") where.platform = platform;
  if (status && status !== "ALL") where.status = status;
  if (deviceId && deviceId !== "ALL") where.deviceId = deviceId;
  if (sender) where.senderNumber = { contains: sender, mode: "insensitive" };
  if (q) where.transactionId = { contains: q, mode: "insensitive" };
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }
  if (minAmount || maxAmount) {
    where.grossAmount = {};
    if (minAmount) where.grossAmount.gte = parseFloat(minAmount);
    if (maxAmount) where.grossAmount.lte = parseFloat(maxAmount);
  }

  const [rows, total] = await Promise.all([
    db.transaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      include: { device: { select: { deviceName: true } } },
    }),
    db.transaction.count({ where }),
  ]);

  return NextResponse.json({
    total,
    limit,
    offset,
    rows: rows.map((r) => ({
      ...r,
      logs: r.logs ? JSON.parse(r.logs) : [],
      deviceName: r.device?.deviceName ?? null,
      device: undefined,
    })),
  });
}
