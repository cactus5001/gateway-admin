import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import crypto from "crypto";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * PATCH /api/keys/[id] — toggle active / update fields
 * DELETE /api/keys/[id] — delete a key
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const existing = await db.merchantApiKey.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Key not found." }, { status: 404 });
  }

  const data: any = {};
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  if (typeof body.isActive === "boolean") {
    data.isActive = body.isActive;
    changes.isActive = { from: existing.isActive, to: body.isActive };
  }
  if (typeof body.label === "string") {
    data.label = body.label;
    changes.label = { from: existing.label, to: body.label };
  }
  if (body.webhookUrl !== undefined) {
    data.webhookUrl = body.webhookUrl || null;
    changes.webhookUrl = { from: existing.webhookUrl, to: data.webhookUrl };
  }
  if (body.expiresAt !== undefined) {
    data.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    changes.expiresAt = {
      from: existing.expiresAt ? existing.expiresAt.toISOString() : null,
      to: data.expiresAt ? data.expiresAt.toISOString() : null,
    };
  }
  if (typeof body.rateLimitPerMinute === "number") {
    data.rateLimitPerMinute = body.rateLimitPerMinute;
    changes.rateLimitPerMinute = { from: existing.rateLimitPerMinute, to: body.rateLimitPerMinute };
  }
  if (Array.isArray(body.allowedIps)) {
    data.allowedIps = body.allowedIps.length > 0 ? JSON.stringify(body.allowedIps) : null;
    changes.allowedIps = {
      from: existing.allowedIps ? safeParse(existing.allowedIps) : [],
      to: body.allowedIps,
    };
  }

  const updated = await db.merchantApiKey.update({ where: { id }, data });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "api_key",
    action: "api_key.updated",
    severity: "info",
    message: `Merchant API key "${updated.label}" updated`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "api_key",
    targetId: id,
    detail: { changes },
  });

  return NextResponse.json({ status: "success", key: updated });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const existing = await db.merchantApiKey.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Key not found." }, { status: 404 });
  }
  await db.merchantApiKey.delete({ where: { id } });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "api_key",
    action: "api_key.deleted",
    severity: "warning",
    message: `Merchant API key "${existing.label}" deleted`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "api_key",
    targetId: id,
    detail: { label: existing.label, keyPrefix: existing.keyPrefix },
  });

  return NextResponse.json({ status: "success" });
}

function safeParse(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function generateWebhookSecret(): string {
  return "whsec_" + crypto.randomBytes(24).toString("hex");
}
