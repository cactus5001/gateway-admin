import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/transactions/[id]/timeline
 *
 * Returns a structured, time-ordered timeline of the transaction's lifecycle:
 * parsed → created → webhook deliveries → status changes → refunds/disputes etc.
 *
 * Sources, merged + sorted ascending by timestamp:
 *   1. Transaction lifecycle fields (parsedAt, createdAt, webhookLastAttemptAt).
 *   2. AuditEvent rows where targetType = 'transaction' AND targetId = txn.id.
 *   3. Webhook attempt context (attempts, responseCode, delivered).
 *
 * Each entry is enriched with: type, label, description, severity, actor,
 * metadata (up to ~6 key-value pairs from the audit event detail JSON).
 */

export type TimelineType =
  | "parsed"
  | "created"
  | "status_change"
  | "webhook"
  | "audit"
  | "refund"
  | "dispute";

export type TimelineSeverity = "info" | "success" | "warning" | "error";

export interface TimelineMetadataItem {
  key: string;
  value: string;
}

export interface TimelineEvent {
  id: string;
  timestamp: string; // ISO 8601
  type: TimelineType;
  label: string;
  description: string;
  severity: TimelineSeverity;
  actor: string; // admin email / "system" / "merchant"
  metadata: TimelineMetadataItem[];
}

interface TimelineResponse {
  timeline: TimelineEvent[];
  merchant: MerchantContext;
}

interface MerchantContext {
  hasKey: boolean;
  hasWebhook: boolean;
  keyLabel: string | null;
  webhookUrl: string | null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;

  try {
    const txn = await db.transaction.findUnique({
      where: { id },
      include: {
        merchantApiKey: {
          select: { id: true, label: true, keyPreview: true, webhookUrl: true },
        },
        device: { select: { id: true, deviceName: true } },
      },
    });

    if (!txn) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 },
      );
    }

    // --- Collect all audit events targeting this transaction ----------
    const auditEvents = await db.auditEvent.findMany({
      where: { targetType: "transaction", targetId: id },
      orderBy: { createdAt: "asc" },
      take: 500, // safety cap
    });

    // Resolve actor admin emails (one lookup per unique admin id).
    const adminIds = new Set<string>();
    for (const e of auditEvents) {
      if (e.actorId && e.actorId !== "system" && !e.actorId.startsWith("merchant:")) {
        adminIds.add(e.actorId);
      }
    }
    const adminLookup = new Map<string, string>();
    if (adminIds.size > 0) {
      const admins = await db.adminProfile.findMany({
        where: { id: { in: Array.from(adminIds) } },
        select: { id: true, email: true },
      });
      for (const a of admins) adminLookup.set(a.id, a.email);
    }

    const events: TimelineEvent[] = [];

    // --- 1. PARSED ------------------------------------------------------
    events.push({
      id: `parsed-${txn.id}`,
      timestamp: txn.parsedAt.toISOString(),
      type: "parsed",
      label: "Parsed from capture",
      description: `${txn.platform} ${txn.transactionType.replace("_", " ").toLowerCase()} of ${txn.netAmount.toFixed(2)} BDT captured via ${txn.captureMethod}.`,
      severity: "info",
      actor: "system",
      metadata: [
        { key: "Platform", value: txn.platform },
        { key: "Sender", value: txn.senderNumber },
        ...(txn.device?.deviceName
          ? [{ key: "Device", value: txn.device.deviceName }]
          : []),
      ],
    });

    // --- 2. CREATED (the transaction record was persisted) ------------
    // createdAt is usually within ms of parsedAt, but if it differs by more
    // than a second we surface it as a distinct event.
    const createdDeltaMs =
      txn.createdAt.getTime() - txn.parsedAt.getTime();
    if (Math.abs(createdDeltaMs) > 1000) {
      events.push({
        id: `created-${txn.id}`,
        timestamp: txn.createdAt.toISOString(),
        type: "created",
        label: "Transaction recorded",
        description: `Persisted to ledger with status ${txn.status}.`,
        severity: "info",
        actor: "system",
        metadata: [
          { key: "Status", value: txn.status },
          { key: "Txn ID", value: txn.transactionId },
        ],
      });
    }

    // --- 3. Audit events (with type inference) ------------------------
    for (const e of auditEvents) {
      const meta = parseMetadata(e.detail);
      const actor = resolveActor(e.actorId, adminLookup);
      const inferred = inferFromAction(e.action, e.severity);

      // Skip the simulated-captured event if it overlaps with the parsed
      // entry (the simulator path records it at near-identical timestamps).
      if (e.action === "transaction.simulated") {
        // Still surface it but as type "audit" with a friendlier label.
        events.push({
          id: `audit-${e.id}`,
          timestamp: e.createdAt.toISOString(),
          type: "audit",
          label: "Captured via simulator",
          description: e.message,
          severity: normalizeSeverity(e.severity),
          actor,
          metadata: meta,
        });
        continue;
      }

      if (e.action === "transaction.bulk_status_update") {
        events.push({
          id: `audit-${e.id}`,
          timestamp: e.createdAt.toISOString(),
          type: inferred.type === "status_change" ? "status_change" : "audit",
          label: "Bulk status update",
          description: e.message,
          severity: normalizeSeverity(e.severity),
          actor,
          metadata: meta,
        });
        continue;
      }

      if (e.action === "transaction.status_changed") {
        const to = pickField(meta, "to");
        const from = pickField(meta, "from");
        const type: TimelineType =
          to === "REFUNDED"
            ? "refund"
            : to === "DISPUTED"
              ? "dispute"
              : "status_change";
        events.push({
          id: `audit-${e.id}`,
          timestamp: e.createdAt.toISOString(),
          type,
          label: labelForStatusChange(from, to),
          description: e.message,
          severity: normalizeSeverity(e.severity),
          actor,
          metadata: meta,
        });
        continue;
      }

      // webhook.* actions
      if (e.action.startsWith("webhook.")) {
        events.push({
          id: `audit-${e.id}`,
          timestamp: e.createdAt.toISOString(),
          type: "webhook",
          label: labelForWebhookAction(e.action, e.severity),
          description: e.message,
          severity: normalizeSeverity(e.severity),
          actor,
          metadata: meta,
        });
        continue;
      }

      // Generic audit fallback
      events.push({
        id: `audit-${e.id}`,
        timestamp: e.createdAt.toISOString(),
        type: inferred.type,
        label: inferred.label,
        description: e.message,
        severity: normalizeSeverity(e.severity),
        actor,
        metadata: meta,
      });
    }

    // --- 4. Webhook delivery (if attempts > 0 and no webhook.* audit --
    // event exists, synthesize one from the transaction fields). ---------
    if (
      txn.webhookAttempts > 0 &&
      txn.webhookLastAttemptAt &&
      !events.some(
        (ev) => ev.type === "webhook" && ev.timestamp === txn.webhookLastAttemptAt!.toISOString(),
      )
    ) {
      events.push({
        id: `webhook-${txn.id}`,
        timestamp: txn.webhookLastAttemptAt.toISOString(),
        type: "webhook",
        label: txn.webhookDelivered
          ? "Webhook delivered"
          : "Webhook delivery failed",
        description: txn.webhookDelivered
          ? `Merchant endpoint accepted delivery (HTTP ${txn.webhookResponseCode ?? "—"}).`
          : `Merchant endpoint rejected or did not respond (HTTP ${txn.webhookResponseCode ?? "—"}).`,
        severity: txn.webhookDelivered ? "success" : "error",
        actor: "system",
        metadata: [
          { key: "Attempts", value: String(txn.webhookAttempts) },
          ...(txn.webhookResponseCode
            ? [{ key: "Response", value: String(txn.webhookResponseCode) }]
            : []),
          ...(txn.merchantApiKey?.label
            ? [{ key: "Key", value: txn.merchantApiKey.label }]
            : []),
          ...(txn.merchantApiKey?.webhookUrl
            ? [{ key: "URL", value: shortenUrl(txn.merchantApiKey.webhookUrl) }]
            : []),
        ],
      });
    }

    // --- Sort ascending by timestamp (oldest first) -------------------
    events.sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );

    const payload: TimelineResponse = {
      timeline: events,
      merchant: {
        hasKey: !!txn.merchantApiKeyId && !!txn.merchantApiKey,
        hasWebhook: !!txn.merchantApiKey?.webhookUrl,
        keyLabel: txn.merchantApiKey?.label ?? null,
        webhookUrl: txn.merchantApiKey?.webhookUrl ?? null,
      },
    };
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to load transaction timeline.",
        detail: err instanceof Error ? err.message : "unknown_error",
      },
      { status: 500 },
    );
  }
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

function normalizeSeverity(s: string): TimelineSeverity {
  if (s === "success" || s === "warning" || s === "error" || s === "info") {
    return s;
  }
  return "info";
}

function resolveActor(
  actorId: string | null,
  adminLookup: Map<string, string>,
): string {
  if (!actorId) return "system";
  if (actorId === "system") return "system";
  if (actorId.startsWith("merchant:")) return "merchant";
  const email = adminLookup.get(actorId);
  return email ?? "admin";
}

/** Parse the audit event `detail` JSON into a flat metadata array. */
function parseMetadata(detailJson: string | null): TimelineMetadataItem[] {
  if (!detailJson) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(detailJson);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object") return [];
  const obj = parsed as Record<string, unknown>;
  const out: TimelineMetadataItem[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    const key = prettyKey(k);
    const value = formatValue(v);
    if (value === "" || value === "—") continue;
    out.push({ key, value });
    if (out.length >= 6) break; // cap
  }
  return out;
}

function prettyKey(k: string): string {
  // camelCase → "Camel Case"
  const spaced = k.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function formatValue(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (Array.isArray(v)) return v.map(String).join(", ");
  if (typeof v === "object" && v !== null) {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

function pickField(meta: TimelineMetadataItem[], key: string): string | null {
  const m = meta.find((x) => x.key.toLowerCase() === key.toLowerCase());
  return m?.value ?? null;
}

function inferFromAction(
  action: string,
  severity: string,
): { type: TimelineType; label: string } {
  if (action.startsWith("webhook.")) {
    return { type: "webhook", label: "Webhook event" };
  }
  if (action.includes("refund")) {
    return { type: "refund", label: "Refund" };
  }
  if (action.includes("dispute")) {
    return { type: "dispute", label: "Dispute" };
  }
  if (action.startsWith("transaction.status")) {
    return { type: "status_change", label: "Status change" };
  }
  // severity-based fallback label
  const label =
    severity === "success"
      ? "Lifecycle event"
      : severity === "error"
        ? "Error event"
        : severity === "warning"
          ? "Warning event"
          : "Event";
  return { type: "audit", label };
}

function labelForStatusChange(
  from: string | null,
  to: string | null,
): string {
  switch (to) {
    case "VERIFIED":
      return "Marked verified";
    case "FAILED":
      return "Marked failed";
    case "DISPUTED":
      return "Marked disputed";
    case "REFUNDED":
      return "Refund issued";
    case "PENDING":
      return "Reset to pending";
    default:
      return from ? `Status: ${from} → ${to}` : "Status changed";
  }
}

function labelForWebhookAction(action: string, severity: string): string {
  if (action === "webhook.delivered") return "Webhook delivered";
  if (action === "webhook.failed") return "Webhook delivery failed";
  if (action === "webhook.retried") {
    return severity === "success"
      ? "Webhook retry succeeded"
      : "Webhook retry failed";
  }
  return "Webhook event";
}

function shortenUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 24 ? u.pathname.slice(0, 21) + "…" : u.pathname;
    return `${u.host}${path}`;
  } catch {
    return url.length > 32 ? url.slice(0, 29) + "…" : url;
  }
}
