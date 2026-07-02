import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { getAuthPayload } from "@/lib/session";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * GET /api/admin/sessions
 *
 * Returns all active (not consumed, not expired) 2FA sessions. Includes the
 * IP address, user agent, created + expires timestamps. The session that the
 * caller used to authenticate (if derivable from the `gw_auth` cookie payload)
 * is flagged with `isCurrent: true` so the UI can hide its revoke button.
 *
 * Returns an empty array gracefully if there are no active sessions.
 */
export async function GET() {
  try {
    const { admin, response } = await requireAdmin();
    if (response) return response;

    // The gw_auth cookie does NOT carry a 2FA session id (it carries the admin
    // id and an expiry). The "current session" therefore refers to whichever
    // 2FA session was most recently consumed by this admin within the last 24h.
    // We treat the latest consumed session as the current one.
    let currentSessionId: string | null = null;
    try {
      const payload = await getAuthPayload();
      if (payload) {
        const latestConsumed = await db.twoFaSession.findFirst({
          where: {
            adminId: payload.adminId,
            isConsumed: true,
          },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        currentSessionId = latestConsumed?.id ?? null;
      }
    } catch {
      // ignore — current session detection is best-effort
    }

    const now = new Date();
    const sessions = await db.twoFaSession.findMany({
      where: {
        adminId: admin!.id,
        isConsumed: false,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
        attemptCount: true,
      },
    });

    return NextResponse.json({
      sessions: sessions.map((s) => ({
        id: s.id,
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        attemptCount: s.attemptCount,
        isCurrent: s.id === currentSessionId,
      })),
      currentSessionId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load sessions." },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/admin/sessions
 *
 * Revoke ALL active 2FA sessions except the most-recently-consumed one (the
 * current admin session). If the current session cannot be derived, every
 * unconsumed session is revoked.
 *
 * Returns the count of revoked sessions.
 */
export async function DELETE(req: NextRequest) {
  try {
    const { admin, response } = await requireAdmin();
    if (response) return response;

    const now = new Date();

    // Derive the current session (latest consumed by this admin) so we don't
    // revoke the caller's own active session.
    let currentSessionId: string | null = null;
    try {
      const payload = await getAuthPayload();
      if (payload) {
        const latestConsumed = await db.twoFaSession.findFirst({
          where: {
            adminId: payload.adminId,
            isConsumed: true,
          },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        currentSessionId = latestConsumed?.id ?? null;
      }
    } catch {
      // ignore — best-effort
    }

    const where = {
      adminId: admin!.id,
      isConsumed: false,
      expiresAt: { gt: now },
      ...(currentSessionId ? { NOT: { id: currentSessionId } } : {}),
    };

    const result = await db.twoFaSession.deleteMany({ where });

    const meta = extractRequestMeta(req);
    await recordAuditEvent({
      category: "admin",
      action: "admin.sessions_revoked_all",
      severity: "warning",
      message: `Revoked ${result.count} active 2FA session${result.count === 1 ? "" : "s"} (all but current).`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin!.id,
      targetType: "admin",
      targetId: admin!.id,
      detail: { revokedCount: result.count, currentSessionId },
    });

    return NextResponse.json({
      status: "success",
      revokedCount: result.count,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to revoke sessions." },
      { status: 500 },
    );
  }
}
