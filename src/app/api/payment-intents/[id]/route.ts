import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/payment-intents/[id]
 * Returns a single payment intent with:
 *  - The full intent record (instructions, amounts, status, expiry)
 *  - The merchant API key (label, keyPreview, webhookUrl)
 *  - Matched transaction(s) — same platform + same net amount within a 1-hour
 *    window of the intent's createdAt (the SDK pairs merchantRef + amount).
 *  - Audit events targeting this intent (targetType=payment_intent).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const intent = await db.paymentIntent.findUnique({
    where: { id },
    include: {
      merchantApiKey: {
        select: {
          id: true,
          label: true,
          keyPreview: true,
          webhookUrl: true,
          webhookSecret: true,
        },
      },
    },
  });

  if (!intent) {
    return NextResponse.json(
      { error: "Payment intent not found." },
      { status: 404 },
    );
  }

  // Find matched transactions: same platform + same net amount, within 1h of intent creation.
  const windowStart = new Date(intent.createdAt.getTime() - 60 * 60 * 1000);
  const windowEnd = new Date(intent.createdAt.getTime() + 60 * 60 * 1000);
  const matchedTxns = await db.transaction.findMany({
    where: {
      platform: intent.platform,
      netAmount: intent.netAmount,
      createdAt: { gte: windowStart, lte: windowEnd },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      transactionId: true,
      platform: true,
      transactionType: true,
      senderNumber: true,
      grossAmount: true,
      cashoutCharge: true,
      netAmount: true,
      status: true,
      captureMethod: true,
      createdAt: true,
      webhookDelivered: true,
      webhookAttempts: true,
      webhookResponseCode: true,
      device: { select: { id: true, deviceName: true } },
    },
  });

  // Audit events targeting this intent
  const auditEvents = await db.auditEvent.findMany({
    where: { targetType: "payment_intent", targetId: id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  // Derived fields for the UI
  const now = new Date();
  const expiresAt = intent.expiresAt;
  const isExpired = expiresAt < now && intent.status === "PENDING";
  const isExpiringSoon =
    intent.status === "PENDING" &&
    expiresAt > now &&
    expiresAt.getTime() - now.getTime() < 5 * 60 * 1000; // < 5 min
  const secondsToExpiry = Math.max(
    0,
    Math.floor((expiresAt.getTime() - now.getTime()) / 1000),
  );

  return NextResponse.json({
    intent: {
      id: intent.id,
      merchantRef: intent.merchantRef,
      platform: intent.platform,
      grossAmount: intent.grossAmount,
      cashoutCharge: intent.cashoutCharge,
      netAmount: intent.netAmount,
      status: isExpired ? "EXPIRED" : intent.status,
      instructions: intent.instructions,
      expiresAt: intent.expiresAt.toISOString(),
      createdAt: intent.createdAt.toISOString(),
      updatedAt: intent.updatedAt.toISOString(),
      merchantApiKey: intent.merchantApiKey
        ? {
            id: intent.merchantApiKey.id,
            label: intent.merchantApiKey.label,
            keyPreview: intent.merchantApiKey.keyPreview,
            webhookUrl: intent.merchantApiKey.webhookUrl,
          }
        : null,
    },
    matchedTransactions: matchedTxns.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
    })),
    auditEvents: auditEvents.map((e) => ({
      id: e.id,
      category: e.category,
      action: e.action,
      severity: e.severity,
      message: e.message,
      detail: e.detail,
      createdAt: e.createdAt.toISOString(),
    })),
    meta: {
      isExpired,
      isExpiringSoon,
      secondsToExpiry,
      matchedCount: matchedTxns.length,
      hasMatch: matchedTxns.length > 0,
    },
  });
}

/**
 * PATCH /api/payment-intents/[id]
 * Update intent status (Verify / Cancel / Re-extend expiry by 30 min).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  const intent = await db.paymentIntent.findUnique({ where: { id } });
  if (!intent) {
    return NextResponse.json(
      { error: "Payment intent not found." },
      { status: 404 },
    );
  }

  let update: any = {};
  let auditAction = "";
  let auditMessage = "";

  if (action === "verify") {
    if (intent.status !== "PENDING") {
      return NextResponse.json(
        { error: "Only PENDING intents can be verified." },
        { status: 400 },
      );
    }
    update = { status: "VERIFIED" };
    auditAction = "payment_intent.verified";
    auditMessage = `Payment intent ${intent.merchantRef || intent.id.slice(-8)} manually verified.`;
  } else if (action === "cancel") {
    if (intent.status !== "PENDING") {
      return NextResponse.json(
        { error: "Only PENDING intents can be cancelled." },
        { status: 400 },
      );
    }
    update = { status: "CANCELLED" };
    auditAction = "payment_intent.cancelled";
    auditMessage = `Payment intent ${intent.merchantRef || intent.id.slice(-8)} cancelled.`;
  } else if (action === "extend") {
    if (intent.status !== "PENDING") {
      return NextResponse.json(
        { error: "Only PENDING intents can be extended." },
        { status: 400 },
      );
    }
    update = {
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    };
    auditAction = "payment_intent.extended";
    auditMessage = `Payment intent ${intent.merchantRef || intent.id.slice(-8)} expiry extended by 30 min.`;
  } else {
    return NextResponse.json(
      { error: "Unknown action. Use 'verify', 'cancel', or 'extend'." },
      { status: 400 },
    );
  }

  const updated = await db.paymentIntent.update({
    where: { id },
    data: update,
  });

  // Record audit event (best-effort)
  try {
    const { recordAuditEvent } = await import("@/lib/audit-event");
    await recordAuditEvent({
      category: "transaction",
      action: auditAction,
      severity: action === "cancel" ? "warning" : "success",
      message: auditMessage,
      detail: JSON.stringify({
        intentId: id,
        merchantRef: intent.merchantRef,
        previousStatus: intent.status,
        newStatus: update.status || intent.status,
        actor: admin.email,
      }),
      actorId: admin.id,
      targetType: "payment_intent",
      targetId: id,
    });
  } catch {
    /* ignore audit errors */
  }

  return NextResponse.json({
    intent: {
      ...updated,
      expiresAt: updated.expiresAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}
