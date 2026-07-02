import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import {
  recordAuditEvent,
  extractRequestMeta,
} from "@/lib/audit-event";
import { generateReport, nextScheduledFor } from "@/lib/report-generator";

/**
 * POST /api/reports/generate
 * Manually trigger (re)generation of a report's file. Accepts `{ reportId }`.
 *
 * - For one-shot reports: regenerates the file in place.
 * - For recurring reports: regenerates the file AND advances `scheduledFor`
 *   to the next run time (so the schedule is preserved).
 *
 * Returns the updated report row.
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const meta = extractRequestMeta(req);
  let body: { reportId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reportId = String(body?.reportId || "").trim();
  if (!reportId) {
    return NextResponse.json(
      { error: "reportId is required." },
      { status: 422 },
    );
  }

  const report = await db.report.findUnique({ where: { id: reportId } });
  if (!report) {
    return NextResponse.json(
      { error: "Report not found." },
      { status: 404 },
    );
  }

  await recordAuditEvent({
    category: "admin",
    action: "report.generate_started",
    severity: "info",
    message: `Manual report generation started: "${report.name}"`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "report",
    targetId: reportId,
    detail: { name: report.name, type: report.type, frequency: report.frequency },
  });

  const ok = await generateReport(reportId);

  // For recurring reports, advance the next-run time so the schedule continues.
  if (report.frequency !== "once") {
    const next = nextScheduledFor(report.frequency);
    if (next) {
      await db.report
        .update({ where: { id: reportId }, data: { scheduledFor: next } })
        .catch(() => {});
    }
  }

  const refreshed = await db.report.findUnique({ where: { id: reportId } });

  await recordAuditEvent({
    category: "admin",
    action: ok ? "report.generate_succeeded" : "report.generate_failed",
    severity: ok ? "success" : "error",
    message: ok
      ? `Report "${report.name}" generated successfully`
      : `Report "${report.name}" generation failed`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "report",
    targetId: reportId,
    detail: ok
      ? {
          rowCount: refreshed?.rowCount ?? null,
          fileSizeBytes: refreshed?.fileSizeBytes ?? null,
        }
      : { error: refreshed?.errorMessage ?? null },
  });

  if (!ok) {
    return NextResponse.json(
      {
        error: refreshed?.errorMessage || "Report generation failed.",
        report: refreshed,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    report: refreshed
      ? {
          ...refreshed,
          filters: refreshed.filters ? safeParse(refreshed.filters) : null,
        }
      : null,
  });
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
