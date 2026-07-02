import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import {
  recordAuditEvent,
  extractRequestMeta,
} from "@/lib/audit-event";

const REPORT_DIR = path.resolve(process.cwd(), "download", "reports");

/**
 * GET /api/reports/[id]
 * Returns the full report row (filters pre-parsed) with a download URL if
 * ready. 404 if the report does not exist.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const report = await db.report.findUnique({ where: { id } });
  if (!report) {
    return NextResponse.json(
      { error: "Report not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ...report,
    filters: report.filters ? safeParse(report.filters) : null,
  });
}

/**
 * DELETE /api/reports/[id]
 * Removes the report (and its on-disk file if applicable).
 */
export async function DELETE(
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

  // Best-effort delete the on-disk file.
  const ext = report.format === "csv" ? "csv" : "json";
  const filePath = path.join(REPORT_DIR, `${id}.${ext}`);
  try {
    await fs.unlink(filePath);
  } catch {
    // file may not exist (PENDING/FAILED) — ignore
  }

  await db.report.delete({ where: { id } });

  await recordAuditEvent({
    category: "admin",
    action: "report.deleted",
    severity: "warning",
    message: `Report "${report.name}" deleted`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "report",
    targetId: id,
    detail: {
      name: report.name,
      type: report.type,
      status: report.status,
    },
  });

  return NextResponse.json({ ok: true });
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
