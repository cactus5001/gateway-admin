import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";
import { generateApiKey, sha256, keyPreview } from "@/lib/crypto";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * GET /api/keys — list all merchant API keys (masked)
 * POST /api/keys — generate a new key. Returns the FULL key ONCE ONLY.
 */
export async function GET() {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const keys = await db.merchantApiKey.findMany({
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    keys: keys.map((k) => ({
      id: k.id,
      label: k.label,
      keyPrefix: k.keyPrefix,
      keyPreview: k.keyPreview,
      allowedIps: k.allowedIps ? safeParse(k.allowedIps) : null,
      webhookUrl: k.webhookUrl,
      isActive: k.isActive,
      createdAt: k.createdAt,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      totalRequests: k.totalRequests,
      rateLimitPerMinute: k.rateLimitPerMinute,
      hasWebhookSecret: !!k.webhookSecret,
    })),
  });
}

function safeParse(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const body = await req.json().catch(() => ({}));
  const label = String(body?.label || "").trim();
  if (!label) {
    return NextResponse.json({ error: "Label is required." }, { status: 422 });
  }

  const fullKey = generateApiKey();
  const allowedIps = Array.isArray(body?.allowedIps) && body.allowedIps.length > 0
    ? JSON.stringify(body.allowedIps.map((s: string) => String(s).trim()).filter(Boolean))
    : null;

  const created = await db.merchantApiKey.create({
    data: {
      label,
      keyPrefix: "pgw_live_",
      keyHash: sha256(fullKey),
      keyPreview: keyPreview(fullKey),
      allowedIps,
      webhookUrl: body?.webhookUrl ? String(body.webhookUrl) : null,
      webhookSecret: body?.webhookSecret ? String(body.webhookSecret) : (body?.webhookUrl ? generateWebhookSecret() : null),
      expiresAt: body?.expiresAt ? new Date(body.expiresAt) : null,
      rateLimitPerMinute: body?.rateLimitPerMinute ? parseInt(body.rateLimitPerMinute, 10) : 60,
    },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "api_key",
    action: "api_key.created",
    severity: "success",
    message: `Merchant API key "${label}" created`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: admin!.id,
    targetType: "api_key",
    targetId: created.id,
    detail: {
      label: created.label,
      keyPrefix: created.keyPrefix,
    },
  });

  return NextResponse.json({
    status: "success",
    // Full key — shown ONCE ONLY in the UI
    fullKey,
    key: {
      id: created.id,
      label: created.label,
      keyPrefix: created.keyPrefix,
      keyPreview: created.keyPreview,
    },
  });
}

function generateWebhookSecret(): string {
  return "whsec_" + crypto.randomBytes(24).toString("hex");
}
