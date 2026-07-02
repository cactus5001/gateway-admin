import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/admin/2fa/stats
 *
 * Aggregate 2FA usage statistics for the Security Center:
 *   - totalIssued   : count of all TwoFaSession records ever created
 *   - totalConsumed : count of TwoFaSession where isConsumed = true
 *   - totalExpired  : count of TwoFaSession that expired without being consumed
 *   - last7Days     : count of TwoFaSession created in the last 7 days
 *   - healthPct     : consumed / (consumed + expired) * 100, rounded (0..100)
 *
 * Returns 0 for all fields if there are no sessions yet (degrades gracefully).
 */
export async function GET() {
  try {
    const { admin, response } = await requireAdmin();
    if (response) return response;
    void admin;

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [totalIssued, totalConsumed, totalExpired, last7Days] =
      await Promise.all([
        db.twoFaSession.count(),
        db.twoFaSession.count({ where: { isConsumed: true } }),
        db.twoFaSession.count({
          where: {
            isConsumed: false,
            expiresAt: { lt: now },
          },
        }),
        db.twoFaSession.count({
          where: { createdAt: { gte: sevenDaysAgo } },
        }),
      ]);

    const denom = totalConsumed + totalExpired;
    const healthPct = denom > 0 ? Math.round((totalConsumed / denom) * 100) : 100;

    return NextResponse.json({
      totalIssued,
      totalConsumed,
      totalExpired,
      last7Days,
      healthPct,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load 2FA stats." },
      { status: 500 },
    );
  }
}
