import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";

/**
 * Shared report-generation engine.
 *
 * Used by both `POST /api/reports` (for "once" reports that generate
 * synchronously) and `POST /api/reports/generate` (manual regen).
 *
 * Writes the rendered file to `/home/z/my-project/download/reports/<id>.<ext>`
 * and updates the Report row's status / size / rowCount / generatedAt /
 * expiresAt / fileUrl / errorMessage fields.
 */

const REPORT_DIR = path.resolve(process.cwd(), "download", "reports");

const EXPIRY_DAYS = 7;

export type ReportType =
  | "daily_summary"
  | "weekly_summary"
  | "monthly_summary"
  | "transaction_export"
  | "audit_export"
  | "custom";

export type ReportFormat = "json" | "csv";

export interface ReportFilters {
  dateRange?: "24h" | "7d" | "30d" | string;
  platform?: string; // "ALL" | "bKash" | "Nagad"
  status?: string; // PENDING | VERIFIED | FAILED | DISPUTED | REFUNDED | ALL
  category?: string; // audit category
  severity?: string; // audit severity
  from?: string; // ISO
  to?: string; // ISO
}

/**
 * Generate (or regenerate) the file for a Report row.
 * Mutates the row in the database.
 *
 * Returns true on success, false on failure (with errorMessage set on the row).
 */
export async function generateReport(reportId: string): Promise<boolean> {
  const report = await db.report.findUnique({ where: { id: reportId } });
  if (!report) return false;

  await db.report.update({
    where: { id: reportId },
    data: { status: "GENERATING", errorMessage: null },
  });

  try {
    // Ensure the reports directory exists.
    await fs.mkdir(REPORT_DIR, { recursive: true });

    const filters: ReportFilters = report.filters
      ? safeParse<ReportFilters>(report.filters) ?? {}
      : {};

    const format = (report.format as ReportFormat) || "json";
    const ext = format === "csv" ? "csv" : "json";
    const filename = `${report.id}.${ext}`;
    const filePath = path.join(REPORT_DIR, filename);

    let content: string;
    let rowCount = 0;

    switch (report.type as ReportType) {
      case "daily_summary":
      case "weekly_summary":
      case "monthly_summary": {
        const summary = await buildSummary(report.type, filters);
        rowCount = summary.rowCount;
        content =
          format === "csv"
            ? renderSummaryCsv(summary)
            : JSON.stringify(summary, null, 2);
        break;
      }
      case "transaction_export": {
        const { rows, headers } = await buildTransactionExport(filters);
        rowCount = rows.length;
        content =
          format === "csv"
            ? renderCsv(headers, rows)
            : JSON.stringify({ headers, rows, generatedAt: new Date().toISOString() }, null, 2);
        break;
      }
      case "audit_export": {
        const { rows, headers } = await buildAuditExport(filters);
        rowCount = rows.length;
        content =
          format === "csv"
            ? renderCsv(headers, rows)
            : JSON.stringify({ headers, rows, generatedAt: new Date().toISOString() }, null, 2);
        break;
      }
      case "custom":
      default: {
        const summary = await buildSummary("daily_summary", filters);
        rowCount = summary.rowCount;
        content =
          format === "csv"
            ? renderSummaryCsv(summary)
            : JSON.stringify(summary, null, 2);
        break;
      }
    }

    await fs.writeFile(filePath, content, "utf8");
    const stat = await fs.stat(filePath);

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    await db.report.update({
      where: { id: reportId },
      data: {
        status: "READY",
        fileUrl: `/api/reports/${reportId}/download`,
        fileSizeBytes: stat.size,
        rowCount,
        generatedAt: now,
        expiresAt,
        errorMessage: null,
      },
    });

    return true;
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Unknown generation error";
    await db.report.update({
      where: { id: reportId },
      data: { status: "FAILED", errorMessage },
    });
    return false;
  }
}

/* ============================================================
   Summary builders
   ============================================================ */

interface SummaryPayload {
  type: string;
  generatedAt: string;
  rangeStart: string;
  rangeEnd: string;
  rowCount: number;
  totalVolume: number;
  totalCount: number;
  successRate: number;
  activeDevices: number;
  pairedDevices: number;
  platformBreakdown: {
    bKash: { count: number; volume: number };
    Nagad: { count: number; volume: number };
  };
  statusBreakdown: { status: string; count: number }[];
  typeBreakdown: { type: string; count: number; volume: number }[];
  topDevices: { deviceName: string; count: number; volume: number }[];
  dailyBreakdown: { date: string; bKash: number; Nagad: number; count: number }[];
}

async function buildSummary(
  type: string,
  filters: ReportFilters,
): Promise<SummaryPayload> {
  // Determine the lookback window.
  // For daily_summary: last 24h
  // For weekly_summary: last 7d
  // For monthly_summary: last 30d
  // The `dateRange` filter (if set) overrides.
  let rangeMs = 24 * 60 * 60 * 1000;
  if (type === "weekly_summary") rangeMs = 7 * 24 * 60 * 60 * 1000;
  if (type === "monthly_summary") rangeMs = 30 * 24 * 60 * 60 * 1000;

  const dr = filters.dateRange;
  if (dr === "24h") rangeMs = 24 * 60 * 60 * 1000;
  if (dr === "7d") rangeMs = 7 * 24 * 60 * 60 * 1000;
  if (dr === "30d") rangeMs = 30 * 24 * 60 * 60 * 1000;

  const now = new Date();
  let rangeStart = new Date(now.getTime() - rangeMs);
  let rangeEnd = now;

  if (filters.from) {
    rangeStart = new Date(filters.from);
  }
  if (filters.to) {
    rangeEnd = new Date(filters.to);
  }

  const txnWhere: any = {
    createdAt: { gte: rangeStart, lte: rangeEnd },
  };
  if (filters.platform && filters.platform !== "ALL") {
    txnWhere.platform = filters.platform;
  }
  if (filters.status && filters.status !== "ALL") {
    txnWhere.status = filters.status;
  }

  const [
    txns,
    activeDevices,
    pairedDevices,
    typeBreakdown,
    statusBreakdown,
  ] = await Promise.all([
    db.transaction.findMany({
      where: txnWhere,
      select: {
        id: true,
        platform: true,
        netAmount: true,
        grossAmount: true,
        status: true,
        transactionType: true,
        createdAt: true,
        deviceId: true,
        device: { select: { id: true, deviceName: true } },
      },
    }),
    db.device.count({ where: { isActive: true, isPaired: true } }),
    db.device.count({ where: { isPaired: true } }),
    db.transaction.groupBy({
      by: ["transactionType"],
      _count: { id: true },
      _sum: { netAmount: true },
      where: txnWhere,
      orderBy: { _count: { id: "desc" } },
    }),
    db.transaction.groupBy({
      by: ["status"],
      _count: { id: true },
      where: txnWhere,
      orderBy: { _count: { id: "desc" } },
    }),
  ]);

  const totalVolume = round2(txns.reduce((s, t) => s + t.netAmount, 0));
  const totalCount = txns.length;
  const verifiedCount = txns.filter((t) => t.status === "VERIFIED").length;
  const successRate =
    totalCount > 0 ? round2((verifiedCount / totalCount) * 100) : 0;

  const platformBreakdown = {
    bKash: {
      count: txns.filter((t) => t.platform === "bKash").length,
      volume: round2(
        txns
          .filter((t) => t.platform === "bKash")
          .reduce((s, t) => s + t.netAmount, 0),
      ),
    },
    Nagad: {
      count: txns.filter((t) => t.platform === "Nagad").length,
      volume: round2(
        txns
          .filter((t) => t.platform === "Nagad")
          .reduce((s, t) => s + t.netAmount, 0),
      ),
    },
  };

  // Top devices by transaction count
  const deviceCounts = new Map<
    string,
    { deviceName: string; count: number; volume: number }
  >();
  for (const t of txns) {
    const deviceId = t.device?.id || t.deviceId || "unknown";
    const deviceName = t.device?.deviceName || "Unknown device";
    const entry = deviceCounts.get(deviceId) ?? {
      deviceName,
      count: 0,
      volume: 0,
    };
    entry.count += 1;
    entry.volume += t.netAmount;
    deviceCounts.set(deviceId, entry);
  }
  const topDevices = Array.from(deviceCounts.values())
    .map((d) => ({
      deviceName: d.deviceName,
      count: d.count,
      volume: round2(d.volume),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Daily breakdown for weekly / monthly summaries
  const dailyMap = new Map<
    string,
    { bKash: number; Nagad: number; count: number }
  >();
  for (const t of txns) {
    const d = new Date(t.createdAt);
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().slice(0, 10);
    const entry = dailyMap.get(key) ?? { bKash: 0, Nagad: 0, count: 0 };
    if (t.platform === "bKash") entry.bKash += t.netAmount;
    if (t.platform === "Nagad") entry.Nagad += t.netAmount;
    entry.count += 1;
    dailyMap.set(key, entry);
  }
  const dailyBreakdown = Array.from(dailyMap.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, v]) => ({
      date,
      bKash: round2(v.bKash),
      Nagad: round2(v.Nagad),
      count: v.count,
    }));

  return {
    type,
    generatedAt: now.toISOString(),
    rangeStart: rangeStart.toISOString(),
    rangeEnd: rangeEnd.toISOString(),
    rowCount: totalCount,
    totalVolume,
    totalCount,
    successRate,
    activeDevices,
    pairedDevices,
    platformBreakdown,
    statusBreakdown: statusBreakdown.map((s) => ({
      status: s.status,
      count: s._count.id,
    })),
    typeBreakdown: typeBreakdown.map((t) => ({
      type: t.transactionType,
      count: t._count.id,
      volume: round2(t._sum.netAmount ?? 0),
    })),
    topDevices,
    dailyBreakdown,
  };
}

function renderSummaryCsv(s: SummaryPayload): string {
  const lines: string[] = [];
  lines.push(`# ${s.type} — generated ${s.generatedAt}`);
  lines.push(`# Range: ${s.rangeStart} → ${s.rangeEnd}`);
  lines.push("");
  lines.push("metric,value");
  lines.push(`total_volume,${s.totalVolume}`);
  lines.push(`total_count,${s.totalCount}`);
  lines.push(`success_rate,${s.successRate}`);
  lines.push(`active_devices,${s.activeDevices}`);
  lines.push(`paired_devices,${s.pairedDevices}`);
  lines.push("");
  lines.push("platform,count,volume");
  lines.push(`bKash,${s.platformBreakdown.bKash.count},${s.platformBreakdown.bKash.volume}`);
  lines.push(`Nagad,${s.platformBreakdown.Nagad.count},${s.platformBreakdown.Nagad.volume}`);
  lines.push("");
  lines.push("status,count");
  for (const sb of s.statusBreakdown) lines.push(`${sb.status},${sb.count}`);
  lines.push("");
  lines.push("type,count,volume");
  for (const tb of s.typeBreakdown) lines.push(`${tb.type},${tb.count},${tb.volume}`);
  lines.push("");
  lines.push("top_device,count,volume");
  for (const d of s.topDevices) {
    lines.push(`${escapeCsv(d.deviceName)},${d.count},${d.volume}`);
  }
  if (s.dailyBreakdown.length > 0) {
    lines.push("");
    lines.push("date,bKash,Nagad,count");
    for (const d of s.dailyBreakdown) {
      lines.push(`${d.date},${d.bKash},${d.Nagad},${d.count}`);
    }
  }
  return lines.join("\n");
}

/* ============================================================
   Transaction export
   ============================================================ */

async function buildTransactionExport(filters: ReportFilters): Promise<{
  headers: string[];
  rows: Record<string, unknown>[];
}> {
  const where: any = {};
  if (filters.platform && filters.platform !== "ALL") {
    where.platform = filters.platform;
  }
  if (filters.status && filters.status !== "ALL") {
    where.status = filters.status;
  }

  // Date range — default to last 30d if not specified.
  const dr = filters.dateRange;
  let rangeMs: number | null = null;
  if (dr === "24h") rangeMs = 24 * 60 * 60 * 1000;
  if (dr === "7d") rangeMs = 7 * 24 * 60 * 60 * 1000;
  if (dr === "30d") rangeMs = 30 * 24 * 60 * 60 * 1000;

  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  } else if (rangeMs != null) {
    where.createdAt = { gte: new Date(Date.now() - rangeMs) };
  }

  const txns = await db.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10_000,
    include: {
      device: { select: { deviceName: true } },
      merchantApiKey: { select: { label: true } },
    },
  });

  const headers = [
    "createdAt",
    "platform",
    "transactionType",
    "captureMethod",
    "senderNumber",
    "grossAmount",
    "cashoutCharge",
    "netAmount",
    "transactionId",
    "status",
    "deviceName",
    "merchantKeyLabel",
    "webhookDelivered",
    "webhookAttempts",
  ];

  const rows = txns.map((t) => ({
    createdAt: t.createdAt.toISOString(),
    platform: t.platform,
    transactionType: t.transactionType,
    captureMethod: t.captureMethod,
    senderNumber: t.senderNumber,
    grossAmount: t.grossAmount.toFixed(2),
    cashoutCharge: t.cashoutCharge.toFixed(2),
    netAmount: t.netAmount.toFixed(2),
    transactionId: t.transactionId,
    status: t.status,
    deviceName: t.device?.deviceName ?? "",
    merchantKeyLabel: t.merchantApiKey?.label ?? "",
    webhookDelivered: t.webhookDelivered ? "true" : "false",
    webhookAttempts: t.webhookAttempts,
  }));

  return { headers, rows };
}

/* ============================================================
   Audit export
   ============================================================ */

async function buildAuditExport(filters: ReportFilters): Promise<{
  headers: string[];
  rows: Record<string, unknown>[];
}> {
  const where: any = {};
  if (filters.category && filters.category !== "ALL") {
    where.category = filters.category;
  }
  if (filters.severity && filters.severity !== "ALL") {
    where.severity = filters.severity;
  }

  const dr = filters.dateRange;
  let rangeMs: number | null = null;
  if (dr === "24h") rangeMs = 24 * 60 * 60 * 1000;
  if (dr === "7d") rangeMs = 7 * 24 * 60 * 60 * 1000;
  if (dr === "30d") rangeMs = 30 * 24 * 60 * 60 * 1000;

  if (filters.from || filters.to) {
    where.createdAt = {};
    if (filters.from) where.createdAt.gte = new Date(filters.from);
    if (filters.to) where.createdAt.lte = new Date(filters.to);
  } else if (rangeMs != null) {
    where.createdAt = { gte: new Date(Date.now() - rangeMs) };
  }

  const events = await db.auditEvent.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 10_000,
  });

  const headers = [
    "createdAt",
    "category",
    "action",
    "severity",
    "message",
    "actorId",
    "targetType",
    "targetId",
    "ipAddress",
    "userAgent",
    "detail",
  ];

  const rows = events.map((e) => ({
    createdAt: e.createdAt.toISOString(),
    category: e.category,
    action: e.action,
    severity: e.severity,
    message: e.message,
    actorId: e.actorId ?? "",
    targetType: e.targetType ?? "",
    targetId: e.targetId ?? "",
    ipAddress: e.ipAddress ?? "",
    userAgent: e.userAgent ?? "",
    detail: e.detail ?? "",
  }));

  return { headers, rows };
}

/* ============================================================
   CSV helpers
   ============================================================ */

function renderCsv(
  headers: string[],
  rows: Record<string, unknown>[],
): string {
  const lines = [headers.map(escapeCsv).join(",")];
  for (const r of rows) {
    lines.push(headers.map((h) => escapeCsv(r[h] ?? "")).join(","));
  }
  return lines.join("\n");
}

function escapeCsv(v: unknown): string {
  const s = v == null ? "" : String(v);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function safeParse<T>(s: string): T | null {
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

/* ============================================================
   Telegram summary builder
   ============================================================ */

export async function buildTelegramSummary(
  reportId: string,
): Promise<string | null> {
  const report = await db.report.findUnique({ where: { id: reportId } });
  if (!report) return null;

  // For summary reports, re-query the data so the message is fresh.
  // For exports, send a small descriptive message instead of the file.
  if (
    report.type === "daily_summary" ||
    report.type === "weekly_summary" ||
    report.type === "monthly_summary"
  ) {
    const filters: ReportFilters = report.filters
      ? safeParse<ReportFilters>(report.filters) ?? {}
      : {};
    const summary = await buildSummary(report.type, filters);
    const dateLabel = new Date().toISOString().slice(0, 10);
    const titleMap: Record<string, string> = {
      daily_summary: "Daily",
      weekly_summary: "Weekly",
      monthly_summary: "Monthly",
    };
    const title = titleMap[report.type] ?? "Gateway";
    return [
      `📊 ${title} Gateway Report — ${dateLabel}`,
      "",
      `Total volume: ৳${summary.totalVolume.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `Transactions: ${summary.totalCount}`,
      `Success rate: ${summary.successRate}%`,
      `Active devices: ${summary.activeDevices}`,
      "",
      `bKash: ${summary.platformBreakdown.bKash.count} txns · ৳${summary.platformBreakdown.bKash.volume}`,
      `Nagad: ${summary.platformBreakdown.Nagad.count} txns · ৳${summary.platformBreakdown.Nagad.volume}`,
      "",
      `Report ID: ${report.id}`,
      report.fileUrl ? `Download: ${report.fileUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  // For exports
  const sizeLabel = report.fileSizeBytes
    ? `${(report.fileSizeBytes / 1024).toFixed(1)} KB`
    : "—";
  const dateLabel = new Date().toISOString().slice(0, 10);
  return [
    `📦 Gateway Export — ${dateLabel}`,
    "",
    `Name: ${report.name}`,
    `Type: ${report.type}`,
    `Format: ${report.format.toUpperCase()}`,
    `Rows: ${report.rowCount ?? 0}`,
    `Size: ${sizeLabel}`,
    "",
    `Report ID: ${report.id}`,
    report.fileUrl ? `Download: ${report.fileUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Compute the next run time for a recurring report based on its frequency.
 * Returns null for "once" reports.
 */
export function nextScheduledFor(frequency: string): Date | null {
  const now = new Date();
  switch (frequency) {
    case "daily":
      // Next day at 00:05 local
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case "weekly":
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    case "monthly":
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    default:
      return null;
  }
}
