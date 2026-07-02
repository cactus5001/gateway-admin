import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/search?q=<query>
 * Global search across transactions, devices, payment intents, API keys,
 * and audit events. Returns up to 5 matches per category.
 *
 * The query is matched case-insensitively against:
 *  - Transactions: transactionId, senderNumber
 *  - Devices: deviceName, deviceModel
 *  - Payment intents: merchantRef, id
 *  - Merchant API keys: label, keyPreview
 *  - Audit events: message, action
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();

  if (q.length < 2) {
    return NextResponse.json({
      transactions: [],
      devices: [],
      intents: [],
      apiKeys: [],
      audit: [],
      total: 0,
    });
  }

  // PostgreSQL: use `mode: 'insensitive'` to get ILIKE behavior (case-insensitive),
  // matching the original SQLite behavior where LIKE was case-insensitive.
  const [transactions, devices, intents, apiKeys, audit] = await Promise.all([
    db.transaction.findMany({
      where: {
        OR: [
          { transactionId: { contains: q, mode: "insensitive" } },
          { senderNumber: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        transactionId: true,
        platform: true,
        transactionType: true,
        senderNumber: true,
        netAmount: true,
        status: true,
        createdAt: true,
      },
    }),
    db.device.findMany({
      where: {
        OR: [
          { deviceName: { contains: q, mode: "insensitive" } },
          { deviceModel: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        deviceName: true,
        deviceModel: true,
        isPaired: true,
        isActive: true,
        status: true,
      },
    }),
    db.paymentIntent.findMany({
      where: {
        OR: [
          { merchantRef: { contains: q, mode: "insensitive" } },
          { id: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        merchantRef: true,
        platform: true,
        netAmount: true,
        status: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
    db.merchantApiKey.findMany({
      where: {
        OR: [
          { label: { contains: q, mode: "insensitive" } },
          { keyPreview: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        label: true,
        keyPreview: true,
        isActive: true,
        createdAt: true,
      },
    }),
    db.auditEvent.findMany({
      where: {
        OR: [
          { message: { contains: q, mode: "insensitive" } },
          { action: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        category: true,
        action: true,
        severity: true,
        message: true,
        createdAt: true,
      },
    }),
  ]);

  const total =
    transactions.length +
    devices.length +
    intents.length +
    apiKeys.length +
    audit.length;

  return NextResponse.json({
    transactions: transactions.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
      kind: "transaction" as const,
    })),
    devices: devices.map((d) => ({ ...d, kind: "device" as const })),
    intents: intents.map((i) => ({
      ...i,
      createdAt: i.createdAt.toISOString(),
      expiresAt: i.expiresAt.toISOString(),
      kind: "intent" as const,
    })),
    apiKeys: apiKeys.map((k) => ({
      ...k,
      createdAt: k.createdAt.toISOString(),
      kind: "apiKey" as const,
    })),
    audit: audit.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
      kind: "audit" as const,
    })),
    total,
  });
}
