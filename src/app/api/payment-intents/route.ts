import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/payment-intents
 * List merchant payment intents with filters (status, platform, merchantRef, from, to).
 * Also expires stale PENDING intents (older than 30 min) before returning.
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  // Expire stale PENDING intents (>30 min old)
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  await db.paymentIntent.updateMany({
    where: { status: "PENDING", expiresAt: { lt: cutoff } },
    data: { status: "EXPIRED" },
  }).catch(() => {});

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const platform = url.searchParams.get("platform");
  const q = url.searchParams.get("q"); // merchantRef search
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "200", 10) || 200, 500);

  const where: any = {};
  if (status && status !== "ALL") where.status = status;
  if (platform && platform !== "ALL") where.platform = platform;
  if (q) where.merchantRef = { contains: q, mode: "insensitive" };
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const [rows, total] = await Promise.all([
    db.paymentIntent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        merchantApiKey: {
          select: { label: true, keyPreview: true },
        },
      },
    }),
    db.paymentIntent.count({ where }),
  ]);

  // Stats by status
  const stats = await db.paymentIntent.groupBy({
    by: ["status"],
    _count: true,
    _sum: { grossAmount: true, netAmount: true },
  });

  return NextResponse.json({
    total,
    rows,
    stats: stats.reduce((acc: Record<string, any>, s) => {
      acc[s.status] = {
        count: s._count,
        grossAmount: s._sum.grossAmount || 0,
        netAmount: s._sum.netAmount || 0,
      };
      return acc;
    }, {}),
  });
}
