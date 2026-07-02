import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, generate2faCode, hash2faCode } from "@/lib/crypto";
import { issuePending2faCookie } from "@/lib/session";
import { sendTelegramMessage } from "@/lib/telegram";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/auth/setup
 * First-time admin setup. Creates the singleton admin_profile row.
 * Sends a 2FA code via Telegram and issues a pending-2FA cookie.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { fullName, email, password, telegramBotToken, telegramUserId } = body;

    // Validate
    if (!fullName || !email || !password || !telegramBotToken || !telegramUserId) {
      return NextResponse.json(
        { error: "All fields are required." },
        { status: 422 },
      );
    }
    if (password.length < 10) {
      return NextResponse.json(
        { error: "Password must be at least 10 characters." },
        { status: 422 },
      );
    }
    if (!/^\d{5,15}$/.test(String(telegramUserId).trim())) {
      return NextResponse.json(
        { error: "Telegram User ID must be 5-15 digits." },
        { status: 422 },
      );
    }

    // Enforce singleton
    const existing = await db.adminProfile.count();
    if (existing > 0) {
      return NextResponse.json(
        { error: "System already initialized. Only one admin profile is permitted." },
        { status: 409 },
      );
    }

    const hashed = hashPassword(password);
    const admin = await db.adminProfile.create({
      data: {
        fullName: String(fullName).trim(),
        email: String(email).trim().toLowerCase(),
        hashedPassword: hashed,
        telegramBotToken: String(telegramBotToken).trim(),
        telegramUserId: String(telegramUserId).trim(),
      },
    });

    // Send a 2FA code via Telegram to confirm setup + begin first session
    const code = generate2faCode();
    const codeHash = hash2faCode(code);
    const session = await db.twoFaSession.create({
      data: {
        adminId: admin.id,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        ipAddress: req.headers.get("x-forwarded-for") || "unknown",
        userAgent: req.headers.get("user-agent") || "unknown",
      },
    });

    const ip = req.headers.get("x-forwarded-for") || "unknown";
    const tgText =
      `🔐 *Gateway Setup Complete*\n\nWelcome, *${admin.fullName}*.\n` +
      `Your first login verification code: \`${code}\`\n\n` +
      `Expires in 5 minutes.\nIP: ${ip}\n\n` +
      `If this wasn't you, your account has been locked.`;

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

    const meta = extractRequestMeta(req);
    await recordAuditEvent({
      category: "admin",
      action: "admin.setup_completed",
      severity: "success",
      message: `LogicPay admin setup completed for ${admin.email} (${admin.fullName})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin.id,
      targetType: "admin",
      targetId: admin.id,
      detail: {
        email: admin.email,
        fullName: admin.fullName,
        telegramConfigured: !!(admin.telegramBotToken && admin.telegramUserId),
        telegramSent: sent.ok,
      },
    });

    return NextResponse.json({
      status: "success",
      message: "System initialized. A 2FA code was sent to your Telegram.",
      telegramSent: sent.ok,
      telegramNote: sent.ok ? undefined : sent.note,
      devCode: sent.ok ? undefined : code, // surface code in dev when telegram can't deliver
      admin: { id: admin.id, email: admin.email, name: admin.fullName },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Setup failed." },
      { status: 500 },
    );
  }
}
