import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  requireSupremeAdmin,
  recordSystemLog,
  extractSupremeRequestMeta,
} from "@/lib/supreme-auth";

/**
 * DELETE /api/supreme/tenants/[id]
 *   Body: `{ confirm: "CONFIRM" }`
 *   Hard-deletes the tenant. Cascade (per schema) wipes their devices,
 *   transactions, api keys, and tenant admins.
 *   Records `TENANT_DELETED` in SystemAccessLog.
 *
 * PATCH /api/supreme/tenants/[id]
 *   Body: `{ action: "suspend" | "reinstate" | "upgrade", reason?, newTier? }`
 *   - suspend: marks the tenant suspended (sets isSuspended=true, isActive=false)
 *   - reinstate: clears suspension
 *   - upgrade: sets subscriptionTier to newTier (validated against FREE/STARTER/PRO/ENTERPRISE)
 *   Records `TENANT_SUSPENDED` / `TENANT_REINSTATED` / `TENANT_TIER_CHANGED`.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireSupremeAdmin(req);
  if (response) return response;
  const meta = extractSupremeRequestMeta(req);
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "CONFIRM") {
    return NextResponse.json(
      {
        error:
          'Confirmation required. Send { confirm: "CONFIRM" } in the body to delete this tenant.',
      },
      { status: 422 },
    );
  }

  const tenant = await db.tenant.findUnique({ where: { id } });
  if (!tenant) {
    return NextResponse.json(
      { error: "Tenant not found." },
      { status: 404 },
    );
  }

  await db.tenant.delete({ where: { id } });

  await recordSystemLog({
    actorType: "SUPREME_ADMIN",
    actorId: admin!.id,
    actorLabel: admin!.username,
    action: "TENANT_DELETED",
    actionCategory: "TENANT_MGMT",
    description: `Tenant "${tenant.businessName}" (${tenant.businessSlug}) was permanently deleted`,
    targetTenantId: tenant.id,
    targetResourceType: "TENANT",
    targetResourceId: tenant.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestPath: meta.requestPath,
    success: true,
  });

  return NextResponse.json({ ok: true, deleted: id });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { admin, response } = await requireSupremeAdmin(req);
  if (response) return response;
  const meta = extractSupremeRequestMeta(req);
  const { id } = await params;

  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || "").toLowerCase();

  const tenant = await db.tenant.findUnique({ where: { id } });
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  }

  if (action === "suspend") {
    const reason = String(body?.reason || "").slice(0, 500);
    await db.tenant.update({
      where: { id },
      data: {
        isSuspended: true,
        isActive: false,
        suspensionReason: reason || null,
        suspendedAt: new Date(),
        suspendedBy: admin!.id,
      },
    });
    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin!.id,
      actorLabel: admin!.username,
      action: "TENANT_SUSPENDED",
      actionCategory: "TENANT_MGMT",
      description: `Tenant "${tenant.businessName}" suspended${reason ? ` — reason: ${reason}` : ""}`,
      targetTenantId: tenant.id,
      targetResourceType: "TENANT",
      targetResourceId: tenant.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });
    return NextResponse.json({ ok: true, action: "suspend" });
  }

  if (action === "reinstate") {
    await db.tenant.update({
      where: { id },
      data: {
        isSuspended: false,
        isActive: true,
        suspensionReason: null,
        suspendedAt: null,
        suspendedBy: null,
      },
    });
    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin!.id,
      actorLabel: admin!.username,
      action: "TENANT_REINSTATED",
      actionCategory: "TENANT_MGMT",
      description: `Tenant "${tenant.businessName}" reinstated`,
      targetTenantId: tenant.id,
      targetResourceType: "TENANT",
      targetResourceId: tenant.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });
    return NextResponse.json({ ok: true, action: "reinstate" });
  }

  if (action === "upgrade") {
    const newTier = String(body?.newTier || "").toUpperCase();
    const allowed = ["FREE", "STARTER", "PRO", "ENTERPRISE"];
    if (!allowed.includes(newTier)) {
      return NextResponse.json(
        { error: `newTier must be one of: ${allowed.join(", ")}` },
        { status: 422 },
      );
    }
    const prevTier = tenant.subscriptionTier;
    await db.tenant.update({
      where: { id },
      data: {
        subscriptionTier: newTier,
        subscriptionStartedAt: new Date(),
      },
    });
    await recordSystemLog({
      actorType: "SUPREME_ADMIN",
      actorId: admin!.id,
      actorLabel: admin!.username,
      action: "TENANT_TIER_CHANGED",
      actionCategory: "TENANT_MGMT",
      description: `Tenant "${tenant.businessName}" tier changed: ${prevTier} → ${newTier}`,
      targetTenantId: tenant.id,
      targetResourceType: "TENANT",
      targetResourceId: tenant.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });
    return NextResponse.json({ ok: true, action: "upgrade", newTier });
  }

  return NextResponse.json(
    { error: `Unknown action "${action}". Use suspend, reinstate, or upgrade.` },
    { status: 422 },
  );
}
