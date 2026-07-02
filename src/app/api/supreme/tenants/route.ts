import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSupremeAdmin } from "@/lib/supreme-auth";

/**
 * GET /api/supreme/tenants
 *
 * Query params: ?search=, ?tier=, ?status=
 *
 * Returns all tenants with `_count` of devices + transactions, plus a slim
 * view of tenant admins (email + fullName). Used by the Supreme Tenant
 * Management view.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireSupremeAdmin(req);
  if (response) return response;

  const url = new URL(req.url);
  const search = url.searchParams.get("search")?.trim() || "";
  const tier = url.searchParams.get("tier")?.trim() || "";
  const status = url.searchParams.get("status")?.trim() || "";

  const where: any = {};
  if (tier && tier !== "ALL") {
    where.subscriptionTier = tier.toUpperCase();
  }
  if (status && status !== "ALL") {
    if (status.toUpperCase() === "ACTIVE") {
      where.isActive = true;
      where.isSuspended = false;
    } else if (status.toUpperCase() === "SUSPENDED") {
      where.isSuspended = true;
    } else if (status.toUpperCase() === "UNVERIFIED") {
      where.isActive = false;
      where.isSuspended = false;
    }
  }
  if (search) {
    where.OR = [
      { businessName: { contains: search, mode: "insensitive" } },
      { businessSlug: { contains: search, mode: "insensitive" } },
      { contactEmail: { contains: search, mode: "insensitive" } },
    ];
  }

  const tenants = await db.tenant.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          devices: true,
          transactions: true,
          tenantAdmins: true,
          merchantApiKeys: true,
        },
      },
      tenantAdmins: {
        select: { id: true, fullName: true, email: true, lastLoginAt: true },
        take: 5,
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return NextResponse.json({
    total: tenants.length,
    tenants: tenants.map((t) => ({
      id: t.id,
      businessName: t.businessName,
      businessSlug: t.businessSlug,
      industry: t.industry,
      websiteUrl: t.websiteUrl,
      logoUrl: t.logoUrl,
      contactEmail: t.contactEmail,
      contactPhone: t.contactPhone,
      subscriptionTier: t.subscriptionTier,
      subscriptionStartedAt: t.subscriptionStartedAt,
      subscriptionExpiresAt: t.subscriptionExpiresAt,
      isActive: t.isActive,
      isSuspended: t.isSuspended,
      suspensionReason: t.suspensionReason,
      suspendedAt: t.suspendedAt,
      suspendedBy: t.suspendedBy,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      telegramVerified: t.telegramVerified,
      deviceCount: t._count.devices,
      transactionCount: t._count.transactions,
      adminCount: t._count.tenantAdmins,
      apiKeyCount: t._count.merchantApiKeys,
      tenantAdmins: t.tenantAdmins,
    })),
  });
}
