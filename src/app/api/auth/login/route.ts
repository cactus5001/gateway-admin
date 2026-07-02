import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, generate2faCode, hash2faCode } from "@/lib/crypto";
import { issuePending2faCookie } from "@/lib/session";
import { sendTelegramMessage } from "@/lib/telegram";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/auth/login
 * Validates email + password. On success, issues a 2FA code via Telegram
 * and a pending-2FA cookie. Implements account lockout after 5 failures.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, password } = body;
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 422 },
      );
    }

    const meta = extractRequestMeta(req);
    const admin = await db.adminProfile.findFirst({
      where: { email: String(email).trim().toLowerCase() },
    });

    // Generic error to prevent enumeration
    const generic = { error: "Invalid email or password.", status: 401 };

    if (!admin) {
      await recordAuditEvent({
        category: "auth",
        action: "login.failed",
        severity: "warning",
        message: `Failed login attempt for unknown email: ${String(email).trim().toLowerCase()}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        actorId: "anonymous",
      });
      return NextResponse.json(generic, { status: 401 });
    }
    if (admin.isLocked) {
      await recordAuditEvent({
        category: "auth",
        action: "login.locked",
        severity: "warning",
        message: `Login rejected — account is locked (${admin.email})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        actorId: admin.id,
        targetType: "admin",
        targetId: admin.id,
      });
      return NextResponse.json(
        { error: "Account is locked due to repeated failed attempts. Check your Telegram for unlock instructions." },
        { status: 423 },
      );
    }

    const ok = verifyPassword(String(password), admin.hashedPassword);
    if (!ok) {
      const failed = admin.failedLoginCount + 1;
      const willLock = failed >= 5;
      await db.adminProfile.update({
        where: { id: admin.id },
        data: {
          failedLoginCount: willLock ? 0 : failed,
          isLocked: willLock,
        },
      });
      if (willLock) {
        // Notify admin via Telegram
        await sendTelegramMessage(
          admin.telegramBotToken,
          admin.telegramUserId,
          `🚨 *Gateway Account Locked*\n\n5 consecutive failed login attempts.\nIP: ${meta.ipAddress || "unknown"}\n\nReset your password or wait for an admin to unlock the account.`,
        );
        await recordAuditEvent({
          category: "auth",
          action: "login.account_locked",
          severity: "error",
          message: `Account auto-locked after 5 failed login attempts (${admin.email})`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          actorId: admin.id,
          targetType: "admin",
          targetId: admin.id,
          detail: { failedLoginCount: failed },
        });
      } else {
        await recordAuditEvent({
          category: "auth",
          action: "login.failed",
          severity: "warning",
          message: `Failed login attempt (${admin.email}) — attempt ${failed} of 5`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          actorId: admin.id,
          targetType: "admin",
          targetId: admin.id,
          detail: { failedLoginCount: failed },
        });
      }
      return NextResponse.json(generic, { status: 401 });
    }

    // Success — reset failure count, issue 2FA
    await db.adminProfile.update({
      where: { id: admin.id },
      data: { failedLoginCount: 0, lastLoginAt: new Date() },
    });

    const code = generate2faCode();
    const codeHash = hash2faCode(code);
    const session = await db.twoFaSession.create({
      data: {
        adminId: admin.id,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        ipAddress: meta.ipAddress || "unknown",
        userAgent: meta.userAgent || "unknown",
      },
    });

    const tgText =
      `🔐 *Gateway Login Alert*\n\nYour verification code: \`${code}\`\n\n` +
      `Expires in 5 minutes.\nIP: ${meta.ipAddress || "unknown"}\n\nIf this wasn't you, your account has been locked.`;

    const sent = await sendTelegramMessage(
      admin.telegramBotToken,
      admin.telegramUserId,
      tgText,
    );

    await issuePending2faCookie({
      sessionId: session.id,
      adminId: admin.id,
      email: admin.email,
    });

    await recordAuditEvent({
      category: "auth",
      action: "login.2fa_issued",
      severity: "info",
      message: `2FA code issued for ${admin.email} (Telegram ${sent.ok ? "delivered" : "fallback to UI"})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin.id,
      targetType: "admin",
      targetId: admin.id,
      detail: { telegramSent: sent.ok, sessionId: session.id },
    });

    return NextResponse.json({
      status: "success",
      message: "2FA code sent to your Telegram.",
      telegramSent: sent.ok,
      telegramNote: sent.ok ? undefined : sent.note,
      devCode: sent.ok ? undefined : code, // surfaced in UI when telegram can't deliver
      email: admin.email,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Login failed." },
      { status: 500 },
    );
  }
}
