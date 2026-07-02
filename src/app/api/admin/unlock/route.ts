import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/admin/unlock
 * Self-unlock (clear isLocked + failedLoginCount). Useful if the admin
 * locked themselves out (after 5 failed attempts).
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const wasLocked = admin!.isLocked;
  await db.adminProfile.update({
    where: { id: admin!.id },
    data: { isLocked: false, failedLoginCount: 0 },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "admin",
    action: "admin.account_unlocked",
    severity: "warning",
    message: `Admin account unlocked for ${admin!.email}`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "admin",
    targetId: admin!.id,
    detail: { wasLocked, priorFailedLoginCount: admin!.failedLoginCount },
  });

  return NextResponse.json({ status: "success" });
}
