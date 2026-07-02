import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/transactions/export
 * Returns a CSV of transactions matching the current filters.
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const platform = url.searchParams.get("platform");
  const status = url.searchParams.get("status");
  const deviceId = url.searchParams.get("deviceId");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const where: any = {};
  if (platform && platform !== "ALL") where.platform = platform;
  if (status && status !== "ALL") where.status = status;
  if (deviceId && deviceId !== "ALL") where.deviceId = deviceId;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const rows = await db.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10000,
    include: { device: { select: { deviceName: true } } },
  });

  const header = [
    "createdAt",
    "platform",
    "transactionType",
    "captureMethod",
    "senderNumber",
    "grossAmount",
    "cashoutCharge",
    "netAmount",
    "transactionId",
    "status",
    "deviceName",
  ];

  const escape = (v: any) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const csv = [
    header.join(","),
    ...rows.map((r) =>
      [
        r.createdAt.toISOString(),
        r.platform,
        r.transactionType,
        r.captureMethod,
        r.senderNumber,
        r.grossAmount.toFixed(2),
        r.cashoutCharge.toFixed(2),
        r.netAmount.toFixed(2),
        r.transactionId,
        r.status,
        r.device?.deviceName ?? "",
      ]
        .map(escape)
        .join(","),
    ),
  ].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transactions-${Date.now()}.csv"`,
    },
  });
}
