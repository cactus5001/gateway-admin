import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/audit-events/[id]
 *
 * Returns a single audit event with the `detail` JSON parsed and a `related`
 * entity lookup (transaction / device / payment_intent / api_key) if the event
 * has a `targetId`. 404 if the event does not exist.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const { id } = await params;
  const event = await db.auditEvent.findUnique({ where: { id } });
  if (!event) {
    return NextResponse.json(
      { error: "Audit event not found." },
      { status: 404 },
    );
  }

  const parsedDetail = event.detail ? safeParse(event.detail) : null;
  const related = await resolveRelated(
    event.targetType,
    event.targetId,
  );

  return NextResponse.json({
    ...event,
    detail: parsedDetail,
    related,
  });
}

/**
 * Look up the related entity referenced by an audit event's `targetType` /
 * `targetId`. Returns `null` when no target is set or the target type is not
 * one of the supported kinds.
 */
async function resolveRelated(
  targetType: string | null,
  targetId: string | null,
): Promise<unknown> {
  if (!targetType || !targetId) return null;
  try {
    if (targetType === "transaction") {
      return await db.transaction.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          transactionId: true,
          platform: true,
          netAmount: true,
          status: true,
          createdAt: true,
        },
      });
    }
    if (targetType === "device") {
      return await db.device.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          deviceName: true,
          deviceModel: true,
          isActive: true,
          isPaired: true,
        },
      });
    }
    if (targetType === "payment_intent") {
      return await db.paymentIntent.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          merchantRef: true,
          status: true,
          netAmount: true,
          platform: true,
          createdAt: true,
        },
      });
    }
    if (targetType === "api_key") {
      return await db.merchantApiKey.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          label: true,
          keyPreview: true,
          isActive: true,
        },
      });
    }
  } catch {
    // Swallow — a missing/malformed related entity must never break the
    // detail response. The UI will fall back to showing the bare target id.
    return null;
  }
  return null;
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
