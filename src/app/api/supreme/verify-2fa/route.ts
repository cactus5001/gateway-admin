import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verify2faCode } from "@/lib/crypto";
import {
  issueSupremeToken,
  recordSystemLog,
  extractSupremeRequestMeta,
  SUPREME_COOKIE_NAME,
  SUPREME_COOKIE_OPTIONS,
} from "@/lib/supreme-auth";

/**
 * POST /api/supreme/verify-2fa
 *
 * Body: `{ username, code }`
 *
 * Verifies the 6-digit code against the latest unconsumed, unexpired
 * `SupremeTwoFaSession` for the named supreme admin. On success, issues
 * a signed supreme-session cookie (24h TTL) and updates `lastLoginAt`.
 *
 * Records `SUPREME_LOGIN_SUCCESS` or `SUPREME_LOGIN_FAILED` in SystemAccessLog.
 */
export async function POST(req: NextRequest) {
  try {
    const meta = extractSupremeRequestMeta(req);
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "").trim();
    const code = String(body?.code || "").trim();

    if (!username || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Username and a 6-digit code are required." },
        { status: 422 },
      );
    }

    const admin = await db.supremeAdmin.findUnique({ where: { username } });
    if (!admin) {
      return NextResponse.json(
        { error: "No pending 2FA session. Please log in again." },
        { status: 401 },
      );
    }
    if (admin.isLocked) {
      return NextResponse.json(
        { error: "Supreme account is locked." },
        { status: 423 },
      );
    }

    // Find the latest unconsumed session for this admin that hasn't expired.
    const session = await db.supremeTwoFaSession.findFirst({
      where: {
        supremeAdminId: admin.id,
        isConsumed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!session) {
      return NextResponse.json(
        { error: "No pending 2FA session. Please log in again." },
        { status: 401 },
      );
    }

    if (session.attemptCount >= 5) {
      await db.supremeTwoFaSession.update({
        where: { id: session.id },
        data: { isConsumed: true },
      });
      await recordSystemLog({
        actorType: "SUPREME_ADMIN",
        actorId: admin.id,
        actorLabel: admin.username,
        action: "SUPREME_LOGIN_FAILED",
        actionCategory: "AUTH",
        description: `Supreme 2FA session locked after 5 failed attempts (${admin.username})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestPath: meta.requestPath,
        success: false,
        errorMessage: "Max attempts exceeded",
      });
      return NextResponse.json(
        { error: "Too many attempts. Please log in again." },
        { status: 401 },
      );
    }

    const ok = verify2faCode(code, session.codeHash);
    if (!ok) {
      const attempts = session.attemptCount + 1;
      const remaining = 5 - attempts;
      await db.supremeTwoFaSession.update({
        where: { id: session.id },
        data: { attemptCount: attempts },
      });
      await recordSystemLog({
        actorType: "SUPREME_ADMIN",
        actorId: admin.id,
        actorLabel: admin.username,
        action: "SUPREME_LOGIN_FAILED",
        actionCategory: "AUTH",
        description: `Supreme 2FA verification failed — attempt ${attempts} of 5 (${admin.username})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestPath: meta.requestPath,
        success: false,
        errorMessage: "Wrong code",
      });
      if (remaining <= 0) {
        return NextResponse.json(
          { error: "Too many attempts. Please log in again." },
          { status: 401 },
        );
      }
      return NextResponse.json(
        {
          error: `Invalid code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        },
        { status: 401 },
      );
    }

    // Success — consume session, issue cookie, bump lastLoginAt.
    await db.supremeTwoFaSession.update({
      where: { id: session.id },
      data: { isConsumed: true },
    });
    await db.supremeAdmin.update({
      where: { id: admin.id },
      data: {
        lastLoginAt: new Date(),
        lastLoginIp: meta.ipAddress,
      },
    });

    const token = issueSupremeToken({
      supremeAdminId: admin.id,
      username: admin.username,
      permissionLevel: admin.permissionLevel,
    });

    const res = NextResponse.json({
      status: "success",
      admin: {
        id: admin.id,
        username: admin.username,
        fullName: admin.fullName,
      },
    });
    res.cookies.set(SUPREME_COOKIE_NAME, token, SUPREME_COOKIE_OPTIONS);

    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin.id,
      actorLabel: admin.username,
      action: "SUPREME_LOGIN_SUCCESS",
      actionCategory: "AUTH",
      description: `Supreme admin ${admin.username} verified 2FA and logged in`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });

    return res;
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Verification failed." },
      { status: 500 },
    );
  }
}
