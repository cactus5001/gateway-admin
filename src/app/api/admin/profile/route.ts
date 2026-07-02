import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * GET  /api/admin/profile — return current admin profile (no secrets)
 * PATCH /api/admin/profile — update fullName / email / telegramBotToken / telegramUserId
 */
export async function GET() {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  return NextResponse.json({
    admin: {
      id: admin!.id,
      fullName: admin!.fullName,
      email: admin!.email,
      telegramBotToken: admin!.telegramBotToken,
      telegramUserId: admin!.telegramUserId,
      telegramConfigured: !!(admin!.telegramBotToken && admin!.telegramUserId),
      setupCompletedAt: admin!.setupCompletedAt,
      lastLoginAt: admin!.lastLoginAt,
      isLocked: admin!.isLocked,
      failedLoginCount: admin!.failedLoginCount,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const data: any = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  if (typeof body.fullName === "string" && body.fullName.trim()) {
    data.fullName = body.fullName.trim();
    changes.fullName = { from: admin!.fullName, to: data.fullName };
  }
  if (typeof body.email === "string" && body.email.trim()) {
    const email = body.email.trim().toLowerCase();
    // ensure uniqueness (exclude self)
    const clash = await db.adminProfile.findFirst({
      where: { email, NOT: { id: admin!.id } },
    });
    if (clash) {
      return NextResponse.json({ error: "Email already in use." }, { status: 409 });
    }
    data.email = email;
    changes.email = { from: admin!.email, to: email };
  }
  if (typeof body.telegramBotToken === "string") {
    data.telegramBotToken = body.telegramBotToken.trim();
    changes.telegramBotToken = {
      from: admin!.telegramBotToken ? "<redacted>" : null,
      to: data.telegramBotToken ? "<redacted>" : null,
    };
  }
  if (typeof body.telegramUserId === "string") {
    const uid = body.telegramUserId.trim();
    if (uid && !/^\d{5,15}$/.test(uid)) {
      return NextResponse.json(
        { error: "Telegram User ID must be 5-15 digits." },
        { status: 422 },
      );
    }
    data.telegramUserId = uid;
    changes.telegramUserId = { from: admin!.telegramUserId, to: uid };
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "No fields to update." }, { status: 422 });
  }

  const updated = await db.adminProfile.update({
    where: { id: admin!.id },
    data,
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "admin",
    action: "admin.profile_updated",
    severity: "info",
    message: `Admin profile updated for ${updated.email}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "admin",
    targetId: admin!.id,
    detail: { changes },
  });

  return NextResponse.json({
    status: "success",
    admin: {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      telegramBotToken: updated.telegramBotToken,
      telegramUserId: updated.telegramUserId,
    },
  });
}
