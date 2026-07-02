import { cookies } from "next/headers";
import crypto from "crypto";

/**
 * Signed, short-lived session cookies.
 * We don't pull in a full JWT library — a HMAC-signed base64 payload is enough
 * for this sandbox and keeps the bundle small.
 */

const SESSION_SECRET = (() => {
  if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
    throw new Error(
      "SESSION_SECRET environment variable is required in production. " +
      "Set it to a cryptographically random string (32+ characters)."
    );
  }
  return process.env.SESSION_SECRET || "gateway-admin-session-secret-dev-only-change-in-prod";
})();

const AUTH_COOKIE = "gw_auth";
const PENDING_2FA_COOKIE = "gw_pending_2fa";

export interface AuthPayload {
  adminId: string;
  email: string;
  name: string;
  issuedAt: number;
  expiresAt: number;
}

export interface Pending2faPayload {
  sessionId: string;
  adminId: string;
  email: string;
  issuedAt: number;
  expiresAt: number;
}

function sign(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verify<T>(token: string): T | null {
  try {
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expected = crypto.createHmac("sha256", SESSION_SECRET).update(data).digest("base64url");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(data, "base64url").toString()) as T;
    return payload;
  } catch {
    return null;
  }
}

/** Issue a full auth cookie (24h TTL) */
export async function issueAuthCookie(payload: Omit<AuthPayload, "issuedAt" | "expiresAt">) {
  const now = Date.now();
  const full: AuthPayload = {
    ...payload,
    issuedAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
  };
  const store = await cookies();
  store.set(AUTH_COOKIE, sign(full), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 24 * 60 * 60,
  });
}

export async function getAuthPayload(): Promise<AuthPayload | null> {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE)?.value;
  if (!token) return null;
  const payload = verify<AuthPayload>(token);
  if (!payload) return null;
  if (payload.expiresAt < Date.now()) return null;
  return payload;
}

export async function clearAuthCookie() {
  const store = await cookies();
  store.delete(AUTH_COOKIE);
}

/** Issue a pending-2FA cookie (5 min TTL) */
export async function issuePending2faCookie(payload: Omit<Pending2faPayload, "issuedAt" | "expiresAt">) {
  const now = Date.now();
  const full: Pending2faPayload = {
    ...payload,
    issuedAt: now,
    expiresAt: now + 5 * 60 * 1000,
  };
  const store = await cookies();
  store.set(PENDING_2FA_COOKIE, sign(full), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 5 * 60,
  });
}

export async function getPending2faPayload(): Promise<Pending2faPayload | null> {
  const store = await cookies();
  const token = store.get(PENDING_2FA_COOKIE)?.value;
  if (!token) return null;
  const payload = verify<Pending2faPayload>(token);
  if (!payload) return null;
  if (payload.expiresAt < Date.now()) return null;
  return payload;
}

export async function clearPending2faCookie() {
  const store = await cookies();
  store.delete(PENDING_2FA_COOKIE);
}

/** Client-side helper: read a cookie by name (for the session bootstrap) */
export function readBrowserCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(new RegExp("(?:^|; )" + name.replace(/([.$?*|{}()[\]\\/+^])/g, "\\$1") + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : undefined;
}
