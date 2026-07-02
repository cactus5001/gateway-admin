import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireMerchantKey, touchMerchantKey } from "@/lib/auth-guard";
import { computeCashoutCharge } from "@/lib/sms-parser";
import { recordAuditEvent, extractRequestMeta } from "@/lib/audit-event";

/**
 * POST /api/v1/payments/create
 * Public merchant endpoint. Creates a payment intent and calculates fees.
 *
 * bKash: 1.85% of gross (min ৳2.00)
 * Nagad: 1.45% of gross (min ৳2.00)
 */
export async function POST(req: NextRequest) {
  const { key, response } = await requireMerchantKey(req);
  if (response) return response;
  if (!key) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  await touchMerchantKey(key.id);

  const body = await req.json().catch(() => ({}));
  const amount = parseFloat(body?.amount);
  const platform = String(body?.platform || "").trim();
  const merchantRef = body?.merchantRef ? String(body.merchantRef) : null;

  // Validation
  if (isNaN(amount) || amount <= 0) {
    return NextResponse.json(
      { status: "error", error: "amount must be a positive number." },
      { status: 422 },
    );
  }
  if (platform !== "bKash" && platform !== "Nagad") {
    return NextResponse.json(
      { status: "error", error: "platform must be 'bKash' or 'Nagad'." },
      { status: 422 },
    );
  }

  const cashoutCharge = Math.round(computeCashoutCharge(platform, amount) * 100) / 100;
  const netAmount = Math.round((amount - cashoutCharge) * 100) / 100;

  const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30-min window
  const instructions =
    platform === "bKash"
      ? `Send ৳${amount.toFixed(2)} via bKash Send Money to 01XXXXXXXXX. Use your order reference "${merchantRef || "ORD"}" as the note.`
      : `Send ৳${amount.toFixed(2)} via Nagad Send Money to 01XXXXXXXXX. Use your order reference "${merchantRef || "ORD"}" as the note.`;

  const intent = await db.paymentIntent.create({
    data: {
      merchantRef,
      platform,
      grossAmount: amount,
      cashoutCharge,
      netAmount,
      instructions,
      expiresAt,
      merchantApiKeyId: key.id,
    },
  });

  const meta = extractRequestMeta(req);
  await recordAuditEvent({
    category: "payment_intent",
    action: "payment_intent.created",
    severity: "info",
    message: `Payment intent created: ${platform} · ৳${amount} (merchant key ${key.keyPrefix}…${key.keyPreview})`,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    actorId: `merchant:${key.id}`,
    targetType: "payment_intent",
    targetId: intent.id,
    detail: {
      platform,
      grossAmount: amount,
      cashoutCharge,
      netAmount,
      merchantRef,
      keyLabel: key.label,
    },
  });

  return NextResponse.json({
    status: "success",
    data: {
      payment_intent_id: intent.id,
      platform,
      gross_amount: amount,
      cashout_charge: cashoutCharge,
      net_amount: netAmount,
      expires_at: intent.expiresAt.toISOString(),
      instructions,
    },
  });
}
