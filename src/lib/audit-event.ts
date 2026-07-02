import { db } from "@/lib/db";
import { broadcast } from "@/lib/realtime";

/**
 * Audit Event recorder.
 *
 * Append-only audit trail surfaced in the Activity Log view. Every meaningful
 * admin/system/transaction/device/webhook/api-key action should be recorded
 * here. Failures are swallowed (logged to console) — audit logging must NEVER
 * break the user-facing operation that triggered it.
 */

export type AuditCategory =
  | "auth"
  | "admin"
  | "transaction"
  | "device"
  | "webhook"
  | "system"
  | "api_key"
  | "payment_intent";

export type AuditSeverity = "info" | "success" | "warning" | "error";

export interface AuditEventInput {
  category: AuditCategory;
  action: string; // e.g. "login.success", "transaction.verified"
  message: string; // human-readable summary
  severity?: AuditSeverity;
  detail?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  actorId?: string | null; // admin id, "system", or "merchant:<keyId>"
  targetId?: string | null;
  targetType?: string | null;
}

export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    const created = await db.auditEvent.create({
      data: {
        category: input.category,
        action: input.action,
        severity: input.severity ?? "info",
        message: input.message,
        detail: input.detail ? JSON.stringify(input.detail) : null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        actorId: input.actorId ?? null,
        targetId: input.targetId ?? null,
        targetType: input.targetType ?? null,
      },
    });
    // Broadcast to realtime clients (notification center) — best-effort.
    broadcast({
      type: "audit:new",
      payload: {
        id: created.id,
        category: created.category,
        action: created.action,
        severity: created.severity,
        message: created.message,
        createdAt: created.createdAt.toISOString(),
      },
    }).catch(() => {});
    // Cap the audit log at 10,000 rows to prevent unbounded table growth.
    // Oldest events are pruned first.
    const count = await db.auditEvent.count();
    if (count > 10_000) {
      const overflow = count - 10_000;
      const oldest = await db.auditEvent.findMany({
        orderBy: { createdAt: "asc" },
        take: overflow,
        select: { id: true },
      });
      if (oldest.length > 0) {
        await db.auditEvent.deleteMany({
          where: { id: { in: oldest.map((e) => e.id) } },
        });
      }
    }
  } catch (err) {
    // Swallow — audit logging must not break the calling operation.
    console.error("[audit-event] failed to record:", err);
  }
}

/**
 * Bulk recorder — for backfilling or batched inserts.
 */
export async function recordAuditEvents(
  inputs: AuditEventInput[],
): Promise<void> {
  if (inputs.length === 0) return;
  try {
    await db.auditEvent.createMany({
      data: inputs.map((input) => ({
        category: input.category,
        action: input.action,
        severity: input.severity ?? "info",
        message: input.message,
        detail: input.detail ? JSON.stringify(input.detail) : null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        actorId: input.actorId ?? null,
        targetId: input.targetId ?? null,
        targetType: input.targetType ?? null,
      })),
    });
  } catch (err) {
    console.error("[audit-event] bulk record failed:", err);
  }
}

/**
 * Helper to extract IP + user-agent from a Next.js Request.
 */
export function extractRequestMeta(req: Request): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  const headers = req.headers;
  const ipAddress =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    null;
  const userAgent = headers.get("user-agent") || null;
  return { ipAddress, userAgent };
}
