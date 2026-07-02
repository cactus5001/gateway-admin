import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import {
  recordAuditEvent,
  extractRequestMeta,
} from "@/lib/audit-event";
import {
  generateReport,
  nextScheduledFor,
  type ReportType,
  type ReportFormat,
  type ReportFilters,
} from "@/lib/report-generator";

const VALID_TYPES = new Set<ReportType>([
  "daily_summary",
  "weekly_summary",
  "monthly_summary",
  "transaction_export",
  "audit_export",
  "custom",
]);
const VALID_FORMATS = new Set<ReportFormat>(["json", "csv"]);
const VALID_FREQUENCIES = new Set(["once", "daily", "weekly", "monthly"]);

/**
 * GET /api/reports
 * Paginated list of reports. Supports `type`, `status`, `frequency`,
 * `q` (name search), `limit` (default 50, max 200), `offset`.
 *
 * Returns `{ rows, total }` with filters pre-parsed into objects.
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const status = url.searchParams.get("status");
  const frequency = url.searchParams.get("frequency");
  const q = url.searchParams.get("q");
  const limit = Math.min(
    parseInt(url.searchParams.get("limit") || "50", 10) || 50,
    200,
  );
  const offset = parseInt(url.searchParams.get("offset") || "0", 10) || 0;

  const where: any = {};
  if (type && type !== "ALL") where.type = type;
  if (status && status !== "ALL") where.status = status;
  if (frequency && frequency !== "ALL") where.frequency = frequency;
  if (q) where.name = { contains: q, mode: "insensitive" };

  const [rows, total] = await Promise.all([
    db.report.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.report.count({ where }),
  ]);

  return NextResponse.json({
    total,
    limit,
    offset,
    rows: rows.map((r) => ({
      ...r,
      filters: r.filters ? safeParse(r.filters) : null,
    })),
  });
}

/**
 * POST /api/reports
 * Create a new report. For "once" frequency reports, generates the file
 * synchronously. For recurring reports, sets `scheduledFor` to the next
 * run time (the generator is NOT invoked — it'll be picked up by the
 * scheduler or triggered manually).
 *
 * Accepts: `{ name, type, format, frequency, filters, sendToTelegram? }`
 */
export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const meta = extractRequestMeta(req);
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = String(body?.name || "").trim();
  const type = String(body?.type || "").trim() as ReportType;
  const format = String(body?.format || "json").trim() as ReportFormat;
  const frequency = String(body?.frequency || "once").trim();
  const filters: ReportFilters | undefined =
    body?.filters && typeof body.filters === "object" ? body.filters : undefined;
  const sendToTelegram = Boolean(body?.sendToTelegram);

  if (!name) {
    return NextResponse.json({ error: "name is required." }, { status: 422 });
  }
  if (!VALID_TYPES.has(type)) {
    return NextResponse.json(
      {
        error: `Invalid type. Must be one of: ${Array.from(VALID_TYPES).join(", ")}`,
      },
      { status: 422 },
    );
  }
  if (!VALID_FORMATS.has(format)) {
    return NextResponse.json(
      {
        error: `Invalid format. Must be one of: ${Array.from(VALID_FORMATS).join(", ")}`,
      },
      { status: 422 },
    );
  }
  if (!VALID_FREQUENCIES.has(frequency)) {
    return NextResponse.json(
      {
        error: `Invalid frequency. Must be one of: ${Array.from(VALID_FREQUENCIES).join(", ")}`,
      },
      { status: 422 },
    );
  }

  const scheduledFor = nextScheduledFor(frequency);

  const created = await db.report.create({
    data: {
      name,
      type,
      format,
      frequency,
      filters: filters ? JSON.stringify(filters) : null,
      status: "PENDING",
      scheduledFor,
    },
  });

  await recordAuditEvent({
    category: "admin",
    action: "report.created",
    severity: "info",
    message: `Report "${name}" created (${type} / ${frequency})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "report",
    targetId: created.id,
    detail: {
      name,
      type,
      format,
      frequency,
      filters,
      scheduledFor: scheduledFor?.toISOString() ?? null,
    },
  });

  // For one-shot reports, generate synchronously.
  if (frequency === "once") {
    await generateReport(created.id);

    if (sendToTelegram) {
      // Defer the Telegram send — non-fatal if it fails.
      try {
        const { buildTelegramSummary } = await import(
          "@/lib/report-generator"
        );
        const summary = await buildTelegramSummary(created.id);
        if (summary) {
          const { sendTelegramMessage } = await import("@/lib/telegram");
          const result = await sendTelegramMessage(
            admin!.telegramBotToken,
            admin!.telegramUserId,
            summary,
          );
          if (result.ok) {
            await db.report.update({
              where: { id: created.id },
              data: { sentToTelegram: true },
            });
          }
        }
      } catch {
        // non-fatal — report was generated
      }
    }
  }

  const refreshed = await db.report.findUnique({ where: { id: created.id } });
  return NextResponse.json({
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
