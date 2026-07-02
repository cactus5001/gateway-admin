import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/admin/login-history?days=14
 *
 * Returns daily login activity for the last `days` days (default 14, max 90).
 * Source: AuditEvent rows where `category = 'auth'`.
 *
 * Success bucket — the audit actions emitted when an admin actually completes
 * the 2FA challenge:
 *   - `auth.2fa_verified`
 *
 * Failure bucket — every other auth event whose action indicates a rejected
 * login attempt (any of the actions below). Other auth actions such as
 * `login.2fa_issued` (a code was issued but not yet verified) are excluded
 * from both buckets.
 *   - `login.failed`
 *   - `login.locked`
 *   - `login.account_locked`
 *   - `auth.2fa_failed`
 *   - `auth.2fa_locked`
 *
 * Response shape: `[{ date: 'YYYY-MM-DD', success: N, failure: N }, ...]` for
 * each day in the range (oldest first), with 0s for days with no events.
 */
const SUCCESS_ACTIONS = new Set(["auth.2fa_verified"]);
const FAILURE_ACTIONS = new Set([
  "login.failed",
  "login.locked",
  "login.account_locked",
  "auth.2fa_failed",
  "auth.2fa_locked",
]);

export async function GET(req: NextRequest) {
  try {
    const { admin, response } = await requireAdmin();
    if (response) return response;
    void admin;

    const url = new URL(req.url);
    const daysRaw = parseInt(url.searchParams.get("days") || "14", 10);
    const days = Math.min(Math.max(Number.isFinite(daysRaw) ? daysRaw : 14, 1), 90);

    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    // Align `from` to local-midnight so day buckets are clean.
    from.setHours(0, 0, 0, 0);

    const events = await db.auditEvent.findMany({
      where: {
        category: "auth",
        createdAt: { gte: from },
      },
      select: { action: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    // Build the day buckets (one per day, oldest first) so the chart always
    // has `days` data points even for days with zero events.
    const buckets = new Map<string, { success: number; failure: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(from.getTime() + i * 24 * 60 * 60 * 1000);
      const key = formatDateKey(d);
      buckets.set(key, { success: 0, failure: 0 });
    }

    for (const ev of events) {
      const key = formatDateKey(ev.createdAt);
      const bucket = buckets.get(key);
      if (!bucket) continue; // event falls outside the requested range
      if (SUCCESS_ACTIONS.has(ev.action)) bucket.success += 1;
      else if (FAILURE_ACTIONS.has(ev.action)) bucket.failure += 1;
    }

    const rows = Array.from(buckets.entries()).map(([date, v]) => ({
      date,
      success: v.success,
      failure: v.failure,
    }));

    const totals = rows.reduce(
      (acc, r) => {
        acc.success += r.success;
        acc.failure += r.failure;
        return acc;
      },
      { success: 0, failure: 0 },
    );

    return NextResponse.json({ days, rows, totals });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load login history." },
      { status: 500 },
    );
  }
}

/** Format a Date as `YYYY-MM-DD` in local time (avoids UTC off-by-one). */
function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
