import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import {
  recordAuditEvent,
  extractRequestMeta,
} from "@/lib/audit-event";
import { sendTelegramMessage } from "@/lib/telegram";
import { buildTelegramSummary } from "@/lib/report-generator";

/**
 * POST /api/reports/[id]/send-telegram
 * Sends a summary message (for daily/weekly/monthly reports) or a small
 * descriptive message (for exports) to the admin's Telegram. Sets
 * `sentToTelegram: true` on success.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const meta = extractRequestMeta(req);
  const { id } = await params;
  const report = await db.report.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json(
      { error: "Report not found." },
      { status: 404 },
    );
  }

  if (!admin?.telegramBotToken || !admin?.telegramUserId) {
    return NextResponse.json(
      { error: "Telegram is not configured for this admin." },
      { status: 400 },
    );
  }

  const text = await buildTelegramSummary(id);
  if (!text) {
    return NextResponse.json(
      { error: "Could not build summary for this report." },
      { status: 500 },
    );
  }

  const result = await sendTelegramMessage(
    admin.telegramBotToken,
    admin.telegramUserId,
    text,
  );

  if (!result.ok) {
    await recordAuditEvent({
      category: "admin",
      action: "report.telegram_failed",
      severity: "warning",
      message: `Telegram delivery failed for report "${report.name}"`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      actorId: admin.id,
      targetType: "report",
      targetId: id,
      detail: { note: result.note ?? null },
    });
    return NextResponse.json(
      { error: result.note || "Telegram delivery failed." },
      { status: 502 },
    );
  }

  await db.report.update({
    where: { id },
    data: { sentToTelegram: true },
  });

  await recordAuditEvent({
    category: "admin",
    action: "report.telegram_sent",
    severity: "success",
    message: `Report "${report.name}" sent to Telegram`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin.id,
    targetType: "report",
    targetId: id,
    detail: { name: report.name, type: report.type },
  });

  return NextResponse.json({ ok: true });
}
