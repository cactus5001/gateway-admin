import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { db } from "@/lib/db";

/**
 * Supreme Admin authentication + SystemAccessLog recorder.
 *
 * Mirrors the patterns established in:
 *   - src/lib/auth-guard.ts    (`requireAdmin` → returns `{ admin, response }`)
 *   - src/lib/session.ts       (HMAC-signed base64url session cookies)
 *   - src/lib/audit-event.ts   (`recordAuditEvent` → swallowed errors, capped table)
 *
 * Supreme admins are platform owners (separate from per-tenant TenantAdmin rows).
 * Their session cookie is `supreme_session` (HMAC-signed, 24h TTL, httpOnly).
 */

const SUPREME_COOKIE = "supreme_session";
const SESSION_SECRET = (() => {
  if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
    throw new Error(
      "SESSION_SECRET environment variable is required in production. " +
      "Set it to a cryptographically random string (32+ characters)."
    );
  }
  return process.env.SESSION_SECRET || "gateway-admin-session-secret-dev-only-change-in-prod";
})();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// ---------------------------------------------------------------------------
// Session cookie signing (mirrors src/lib/session.ts)
// ---------------------------------------------------------------------------

export interface SupremeAuthPayload {
  supremeAdminId: string;
  username: string;
  permissionLevel: number;
  issuedAt: number;
  expiresAt: number;
}

function sign(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

function verify<T>(token: string): T | null {
  try {
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expected = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(data)
      .digest("base64url");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    return JSON.parse(Buffer.from(data, "base64url").toString()) as T;
  } catch {
    return null;
  }
}

/** Build a signed supreme-session token (call from a server action / API route). */
export function issueSupremeToken(
  payload: Omit<SupremeAuthPayload, "issuedAt" | "expiresAt">,
): string {
  const now = Date.now();
  const full: SupremeAuthPayload = {
    ...payload,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  return sign(full);
}

/** Cookie name (exported so route handlers can set/clear it consistently). */
export const SUPREME_COOKIE_NAME = SUPREME_COOKIE;

/** Cookie options for `cookies().set(SUPREME_COOKIE_NAME, token, ...)`. */
export const SUPREME_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: Math.floor(SESSION_TTL_MS / 1000),
};

/** Verify a supreme-session token string and return the payload (or null). */
export function verifySupremeToken(token: string): SupremeAuthPayload | null {
  const payload = verify<SupremeAuthPayload>(token);
  if (!payload) return null;
  if (payload.expiresAt < Date.now()) return null;
  return payload;
}

/** Read + verify the supreme_session cookie directly from a NextRequest. */
export function readSupremePayload(
  req: NextRequest,
): SupremeAuthPayload | null {
  const token = req.cookies.get(SUPREME_COOKIE)?.value;
  if (!token) return null;
  return verifySupremeToken(token);
}

// ---------------------------------------------------------------------------
// Public type — a slim, serializable view of a SupremeAdmin row.
// ---------------------------------------------------------------------------

export interface SupremeAdminInfo {
  id: string;
  username: string;
  fullName: string;
  telegramId: string;
  permissionLevel: number; // 1=standard, 2=superuser, 3=root
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  failedLoginCount: number;
  isLocked: boolean;
  lockedAt: Date | null;
  createdAt: Date;
}

// ---------------------------------------------------------------------------
// requireSupremeAdmin — mirrors `requireAdmin()` in src/lib/auth-guard.ts.
// Returns `{ admin, response }` — `response` is a 401 NextResponse when auth
// fails, `null` on success. Callers short-circuit with `if (response) return response;`.
// ---------------------------------------------------------------------------

export async function requireSupremeAdmin(req: NextRequest): Promise<{
  admin: SupremeAdminInfo | null;
  response: NextResponse | null;
}> {
  const payload = readSupremePayload(req);
  if (!payload) {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Supreme admin authentication required." },
        { status: 401 },
      ),
    };
  }

  const row = await db.supremeAdmin.findUnique({
    where: { id: payload.supremeAdminId },
  });

  if (!row) {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Supreme admin not found." },
        { status: 401 },
      ),
    };
  }

  // Defense-in-depth: reject locked accounts and mismatched usernames
  // (in case a username was changed after the cookie was issued).
  if (row.isLocked || row.username !== payload.username) {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Supreme admin session invalid or account locked." },
        { status: 401 },
      ),
    };
  }

  return {
    admin: {
      id: row.id,
      username: row.username,
      fullName: row.fullName,
      telegramId: row.telegramId,
      permissionLevel: row.permissionLevel,
      lastLoginAt: row.lastLoginAt,
      lastLoginIp: row.lastLoginIp,
      failedLoginCount: row.failedLoginCount,
      isLocked: row.isLocked,
      lockedAt: row.lockedAt,
      createdAt: row.createdAt,
    },
    response: null,
  };
}

// ---------------------------------------------------------------------------
// SystemAccessLog — mirrors `recordAuditEvent()` in src/lib/audit-event.ts.
// Failures are swallowed (logged to console) so logging never breaks the
// calling operation. The table is capped at 20,000 rows (oldest pruned first).
// ---------------------------------------------------------------------------

export type SystemActorType =
  | "SUPREME_ADMIN"
  | "TENANT_ADMIN"
  | "SYSTEM"
  | "API_KEY"
  | "MOBILE_CLIENT";

export type SystemActionCategory =
  | "AUTH"
  | "TENANT_MGMT"
  | "TRANSACTION"
  | "DEVICE"
  | "API_KEY"
  | "SYSTEM";

export interface SystemLogParams {
  actorType: SystemActorType;
  actorId?: string | null;
  actorLabel?: string | null; // human-readable: "admin@acme.com"
  action: string; // e.g. "TENANT_SUSPENDED", "PASSWORD_RESET_TRIGGERED"
  actionCategory: SystemActionCategory;
  description?: string | null;
  targetTenantId?: string | null; // FK to Tenant (nullable for system-wide actions)
  targetResourceType?: string | null;
  targetResourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestPath?: string | null;
  success?: boolean;
  errorMessage?: string | null;
}

const SYSTEM_LOG_CAP = 20_000;

export async function recordSystemLog(
  params: SystemLogParams,
): Promise<void> {
  try {
    await db.systemAccessLog.create({
      data: {
        actorType: params.actorType,
        actorId: params.actorId ?? null,
        actorLabel: params.actorLabel ?? null,
        action: params.action,
        actionCategory: params.actionCategory,
        description: params.description ?? null,
        targetTenantId: params.targetTenantId ?? null,
        targetResourceType: params.targetResourceType ?? null,
        targetResourceId: params.targetResourceId ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
        requestPath: params.requestPath ?? null,
        success: params.success ?? true,
        errorMessage: params.errorMessage ?? null,
      },
    });

    // Cap the log at SYSTEM_LOG_CAP rows (mirrors the audit-event cap pattern).
    const count = await db.systemAccessLog.count();
    if (count > SYSTEM_LOG_CAP) {
      const overflow = count - SYSTEM_LOG_CAP;
      const oldest = await db.systemAccessLog.findMany({
        orderBy: { createdAt: "asc" },
        take: overflow,
        select: { id: true },
      });
      if (oldest.length > 0) {
        await db.systemAccessLog.deleteMany({
          where: { id: { in: oldest.map((e) => e.id) } },
        });
      }
    }
  } catch (err) {
    // Swallow — system logging must not break the calling operation.
    console.error("[system-access-log] failed to record:", err);
  }
}

/**
 * Extract IP + user-agent + path from a NextRequest.
 * Mirrors `extractRequestMeta()` in src/lib/audit-event.ts.
 */
export function extractSupremeRequestMeta(req: NextRequest): {
  ipAddress: string | null;
  userAgent: string | null;
  requestPath: string | null;
} {
  const headers = req.headers;
  const ipAddress =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    null;
  const userAgent = headers.get("user-agent") || null;
  const requestPath = req.nextUrl?.pathname ?? null;
  return { ipAddress, userAgent, requestPath };
}
