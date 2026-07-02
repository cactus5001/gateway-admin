import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, generate2faCode, hash2faCode } from "@/lib/crypto";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  recordSystemLog,
  extractSupremeRequestMeta,
} from "@/lib/supreme-auth";

/**
 * POST /api/supreme/login
 *
 * Validates supreme admin username + password. On success, issues a 6-digit
 * 2FA code (bcrypt cost 10) stored in `SupremeTwoFaSession` (5-min expiry),
 * attempts Telegram delivery to `supremeAdmin.telegramId` — if delivery fails
 * (sandbox), the code is surfaced in the response as `devCode`.
 *
 * Implements account lockout after 5 failed attempts. Records every attempt
 * in `SystemAccessLog` under action `SUPREME_LOGIN_ATTEMPT`.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "").trim();
    const password = String(body?.password || "");
    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 422 },
      );
    }

    const meta = extractSupremeRequestMeta(req);
    const admin = await db.supremeAdmin.findUnique({
      where: { username },
    });

    // Generic 401 to prevent enumeration.
    const unauthorized = (msg = "Invalid credentials.") =>
      NextResponse.json({ error: msg }, { status: 401 });

    if (!admin) {
      await recordSystemLog({
        actorType: "SUPREME_ADMIN",
        actorId: null,
        actorLabel: username,
        action: "SUPREME_LOGIN_ATTEMPT",
        actionCategory: "AUTH",
        description: `Failed supreme login for unknown username "${username}"`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestPath: meta.requestPath,
        success: false,
        errorMessage: "Unknown username",
      });
      return unauthorized();
    }

    if (admin.isLocked) {
      await recordSystemLog({
        actorType: "SUPREME_ADMIN",
        actorId: admin.id,
        actorLabel: admin.username,
        action: "SUPREME_LOGIN_ATTEMPT",
        actionCategory: "AUTH",
        description: `Login rejected — supreme account locked (${admin.username})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestPath: meta.requestPath,
        success: false,
        errorMessage: "Account locked",
      });
      return NextResponse.json(
        {
          error:
            "Supreme account is locked. Contact another root admin to unlock.",
        },
        { status: 423 },
      );
    }

    const ok = verifyPassword(password, admin.hashedPassword);
    if (!ok) {
      const failed = admin.failedLoginCount + 1;
      const willLock = failed >= 5;
      await db.supremeAdmin.update({
        where: { id: admin.id },
        data: {
          failedLoginCount: willLock ? 0 : failed,
          isLocked: willLock,
          lockedAt: willLock ? new Date() : null,
        },
      });
      await recordSystemLog({
        actorType: "SUPREME_ADMIN",
        actorId: admin.id,
        actorLabel: admin.username,
        action: "SUPREME_LOGIN_ATTEMPT",
        actionCategory: "AUTH",
        description: `Failed supreme login attempt ${failed} of 5 for ${admin.username}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestPath: meta.requestPath,
        success: false,
        errorMessage: willLock ? "Account auto-locked" : "Wrong password",
      });
      if (willLock) {
        return NextResponse.json(
          {
            error:
              "Supreme account locked after 5 failed attempts. Contact another root admin to unlock.",
          },
          { status: 423 },
        );
      }
      return unauthorized();
    }

    // Success — reset failure count, issue 2FA.
    await db.supremeAdmin.update({
      where: { id: admin.id },
      data: { failedLoginCount: 0 },
    });

    const code = generate2faCode();
    const codeHash = hash2faCode(code);
    const session = await db.supremeTwoFaSession.create({
      data: {
        supremeAdminId: admin.id,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        ipAddress: meta.ipAddress || "unknown",
        userAgent: meta.userAgent || "unknown",
      },
    });

    // Telegram delivery — best-effort. In the sandbox, the seeded
    // supreme admin has telegramId="0", which will fail and surface the
    // code in the response (devCode).
    const tgText =
      `🔐 *LogicPay Supreme Access*\n\n` +
      `Verification code: \`${code}\`\n\n` +
      `Expires in 5 minutes.\n` +
      `IP: ${meta.ipAddress || "unknown"}\n\n` +
      `If this wasn't you, your supreme account may be compromised.`;

    const botToken = process.env.SUPREME_TELEGRAM_BOT_TOKEN || "";
    const sent = await sendTelegramMessage(botToken, admin.telegramId, tgText);

    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin.id,
      actorLabel: admin.username,
      action: "SUPREME_LOGIN_ATTEMPT",
      actionCategory: "AUTH",
      description: `2FA code issued for supreme admin ${admin.username} (Telegram ${sent.ok ? "delivered" : "fallback to UI"})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });

    return NextResponse.json({
      status: "pending-2fa",
      email: admin.username,
      sessionId: session.id,
      telegramSent: sent.ok,
      devCode: sent.ok ? undefined : code,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Supreme login failed." },
      { status: 500 },
    );
  }
}
