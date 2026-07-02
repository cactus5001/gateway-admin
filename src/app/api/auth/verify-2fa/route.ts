import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verify2faCode } from "@/lib/crypto";
import { getPending2faPayload, clearPending2faCookie, issueAuthCookie } from "@/lib/session";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/auth/verify-2fa
 * Validates the 6-digit code against the pending 2FA session.
 * On success: marks session consumed, issues a full auth cookie.
 */
export async function POST(req: NextRequest) {
  try {
    const pending = await getPending2faPayload();
    if (!pending) {
      return NextResponse.json(
        { error: "No pending 2FA session. Please log in again." },
        { status: 401 },
      );
    }

    const meta = extractRequestMeta(req);
    const body = await req.json().catch(() => ({}));
    const code = String(body?.code || "").trim();
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Code must be 6 digits." },
        { status: 422 },
      );
    }

    const session = await db.twoFaSession.findUnique({
      where: { id: pending.sessionId },
    });
    if (!session) {
      await clearPending2faCookie();
      return NextResponse.json(
        { error: "Session expired. Please log in again." },
        { status: 401 },
      );
    }
    if (session.isConsumed) {
      return NextResponse.json(
        { error: "Code already used. Please log in again." },
        { status: 401 },
      );
    }
    if (session.expiresAt < new Date()) {
      await clearPending2faCookie();
      return NextResponse.json(
        { error: "Code expired. Please log in again." },
        { status: 401 },
      );
    }
    if (session.attemptCount >= 5) {
      await db.twoFaSession.delete({ where: { id: session.id } });
      await clearPending2faCookie();
      await recordAuditEvent({
        category: "auth",
        action: "auth.2fa_locked",
        severity: "error",
        message: `2FA session locked after 5 failed attempts (admin ${pending.adminId})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        actorId: pending.adminId,
        targetType: "admin",
        targetId: pending.adminId,
        detail: { sessionId: session.id },
      });
      return NextResponse.json(
        { error: "Too many attempts. Please log in again." },
        { status: 401 },
      );
    }

    const ok = verify2faCode(code, session.codeHash);
    if (!ok) {
      const attempts = session.attemptCount + 1;
      await db.twoFaSession.update({
        where: { id: session.id },
        data: { attemptCount: attempts },
      });
      const remaining = 5 - attempts;
      if (remaining <= 0) {
        await recordAuditEvent({
          category: "auth",
          action: "auth.2fa_locked",
          severity: "error",
          message: `2FA session locked after 5 failed attempts (admin ${pending.adminId})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          actorId: pending.adminId,
          targetType: "admin",
          targetId: pending.adminId,
          detail: { sessionId: session.id, attempts },
        });
        await clearPending2faCookie();
        return NextResponse.json(
          { error: "Too many attempts. Please log in again." },
          { status: 401 },
        );
      }
      await recordAuditEvent({
        category: "auth",
        action: "auth.2fa_failed",
        severity: "warning",
        message: `2FA verification failed — attempt ${attempts} of 5 (admin ${pending.adminId})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        actorId: pending.adminId,
        targetType: "admin",
        targetId: pending.adminId,
        detail: { sessionId: session.id, attempts, remaining },
      });
      return NextResponse.json(
        { error: `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.` },
        { status: 401 },
      );
    }

    // Success
    await db.twoFaSession.update({
      where: { id: session.id },
      data: { isConsumed: true },
    });

    const admin = await db.adminProfile.findUnique({
      where: { id: pending.adminId },
    });
    if (!admin) {
      await clearPending2faCookie();
      return NextResponse.json({ error: "Admin not found." }, { status: 401 });
    }

    await issueAuthCookie({
      adminId: admin.id,
      email: admin.email,
      name: admin.fullName,
    });
    await clearPending2faCookie();

    await recordAuditEvent({
      category: "auth",
      action: "auth.2fa_verified",
      severity: "success",
      message: `2FA verification succeeded for ${admin.email}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin.id,
      targetType: "admin",
      targetId: admin.id,
      detail: { sessionId: session.id },
    });

    return NextResponse.json({
      status: "success",
      admin: { id: admin.id, email: admin.email, name: admin.fullName },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Verification failed." },
      { status: 500 },
    );
  }
}
