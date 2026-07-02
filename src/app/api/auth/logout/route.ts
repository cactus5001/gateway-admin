import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookie } from "@/lib/session";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";
import { getAuthPayload } from "@/lib/session";

export async function POST(req: NextRequest) {
  const meta = extractRequestMeta(req);
  const payload = await getAuthPayload();
  await clearAuthCookie();
  if (payload?.adminId) {
    await recordAuditEvent({
      category: "auth",
      action: "auth.logout",
      severity: "info",
      message: `Admin logged out (session for admin ${payload.adminId})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: payload.adminId,
      targetType: "admin",
      targetId: payload.adminId,
    });
  }
  return NextResponse.json({ status: "success" });
}
