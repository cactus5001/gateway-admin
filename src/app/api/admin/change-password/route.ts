import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { verifyPassword, hashPassword } from "@/lib/crypto";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/admin/change-password
 * Body: { currentPassword, newPassword }
 * Verifies current password, then sets the new one (bcrypt cost 12).
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const { currentPassword, newPassword } = body;

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Current and new passwords are required." },
      { status: 422 },
    );
  }
  if (String(newPassword).length < 10) {
    return NextResponse.json(
      { error: "New password must be at least 10 characters." },
      { status: 422 },
    );
  }

  const meta = extractRequestMeta(req);
  const ok = verifyPassword(String(currentPassword), admin!.hashedPassword);
  if (!ok) {
    await recordAuditEvent({
      category: "admin",
      action: "admin.password_change_failed",
      severity: "warning",
      message: `Password change rejected — current password incorrect (${admin!.email})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin!.id,
      targetType: "admin",
      targetId: admin!.id,
    });
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 401 },
    );
  }

  const hashed = hashPassword(String(newPassword));
  await db.adminProfile.update({
    where: { id: admin!.id },
    data: { hashedPassword: hashed, failedLoginCount: 0, isLocked: false },
  });

  await recordAuditEvent({
    category: "admin",
    action: "admin.password_changed",
    severity: "success",
    message: `Admin password changed for ${admin!.email}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "admin",
    targetId: admin!.id,
  });

  return NextResponse.json({ status: "success" });
}
