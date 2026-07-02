import { NextRequest, NextResponse } from "next/server";
import {
  requireSupremeAdmin,
  recordSystemLog,
  extractSupremeRequestMeta,
  SUPREME_COOKIE_NAME,
} from "@/lib/supreme-auth";

/**
 * POST /api/supreme/logout
 *
 * Clears the supreme_session cookie. Records SUPREME_LOGOUT in SystemAccessLog.
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireSupremeAdmin(req);
  const meta = extractSupremeRequestMeta(req);

  if (admin) {
    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin.id,
      actorLabel: admin.username,
      action: "SUPREME_LOGOUT",
      actionCategory: "AUTH",
      description: `Supreme admin ${admin.username} logged out`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SUPREME_COOKIE_NAME, "", {
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
