import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import crypto from "crypto";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/keys/[id]/regenerate-webhook
 * Generates a new webhook signing secret and returns it ONCE.
 */
export async function POST(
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

  const newSecret = "whsec_" + crypto.randomBytes(24).toString("hex");
  await db.merchantApiKey.update({
    where: { id },
    data: { webhookSecret: newSecret },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "api_key",
    action: "api_key.webhook_regenerated",
    severity: "info",
    message: `Webhook signing secret regenerated for merchant API key "${existing.label}"`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "api_key",
    targetId: id,
    detail: { label: existing.label, keyPrefix: existing.keyPrefix },
  });

  return NextResponse.json({
    status: "success",
    webhookSecret: newSecret, // shown ONCE ONLY
  });
}
