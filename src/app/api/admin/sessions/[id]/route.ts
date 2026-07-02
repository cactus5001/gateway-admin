import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * DELETE /api/admin/sessions/[id]
 *
 * Revoke a single 2FA session by id. Returns 200 on success, 404 if the
 * session does not exist (or does not belong to the current admin).
 *
 * Revoking the most-recently-consumed ("current") session is allowed — the
 * caller's gw_auth cookie is independent of TwoFaSession records, so revoking
 * it doesn't log them out. The UI hides the revoke button on the current row
 * anyway, but the endpoint defends itself.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { admin, response } = await requireAdmin();
    if (response) return response;

    const { id } = await params;
    const session = await db.twoFaSession.findUnique({
      where: { id },
      select: {
        id: true,
        adminId: true,
        ipAddress: true,
        userAgent: true,
        isConsumed: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!session || session.adminId !== admin!.id) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }

    await db.twoFaSession.delete({ where: { id } });

    const meta = extractRequestMeta(req);
    await recordAuditEvent({
      category: "admin",
      action: "admin.session_revoked",
      severity: "warning",
      message: `2FA session ${id.substring(0, 8)} revoked (was ${session.isConsumed ? "consumed" : "pending"}, IP ${session.ipAddress ?? "unknown"}).`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin!.id,
      targetType: "admin",
      targetId: admin!.id,
      detail: {
        sessionId: id,
        sessionIp: session.ipAddress,
        sessionUserAgent: session.userAgent,
        wasConsumed: session.isConsumed,
        wasExpired: session.expiresAt < new Date(),
      },
    });

    return NextResponse.json({ status: "success" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to revoke session." },
      { status: 500 },
    );
  }
}
