import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

const REPORT_DIR = path.resolve(process.cwd(), "download", "reports");

/**
 * GET /api/reports/[id]/download
 * Streams the generated report file. Returns 404 if the report doesn't
 * exist, isn't READY, has expired, or the file is missing on disk.
 *
 * Content-Type:
 *   - json → application/json
 *   - csv  → text/csv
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

  if (report.status !== "READY") {
    return NextResponse.json(
      { error: `Report is not ready (status: ${report.status}).` },
      { status: 409 },
    );
  }

  if (report.expiresAt && report.expiresAt < new Date()) {
    // Mark as EXPIRED in the DB so the UI reflects the truth.
    await db.report
      .update({ where: { id }, data: { status: "EXPIRED" } })
      .catch(() => {});
    return NextResponse.json(
      { error: "Report has expired." },
      { status: 410 },
    );
  }

  const ext = report.format === "csv" ? "csv" : "json";
  const filePath = path.join(REPORT_DIR, `${id}.${ext}`);
  let fileBuffer: Buffer;
  try {
    fileBuffer = await fs.readFile(filePath);
  } catch {
    return NextResponse.json(
      { error: "Report file is missing on disk." },
      { status: 404 },
    );
  }

  const contentType =
    report.format === "csv" ? "text/csv; charset=utf-8" : "application/json";
  const safeName = report.name.replace(/[^a-zA-Z0-9-_]+/g, "_").slice(0, 60);
  const filename = `${safeName || "report"}-${id.slice(0, 8)}.${ext}`;

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(fileBuffer.length),
      "Cache-Control": "no-store",
    },
  });
}
