import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthPayload } from "@/lib/session";

/** Require an authenticated admin session. Returns the admin record or a 401. */
export async function requireAdmin() {
  const payload = await getAuthPayload();
  if (!payload) {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }
  const admin = await db.adminProfile.findUnique({
    where: { id: payload.adminId },
  });
  if (!admin) {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Admin not found." },
        { status: 401 },
      ),
    };
  }
  return { admin, response: null };
}

/** Resolve + validate a merchant API key from the Authorization header. */
export async function requireMerchantKey(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+(pgw_live_[a-f0-9]+)$/i);
  if (!m) {
    return {
      key: null,
      response: NextResponse.json(
        { error: "Missing or invalid API key. Expected: Bearer pgw_live_..." },
        { status: 401 },
      ),
    };
  }
  const fullKey = m[1];
  // SHA-256 hash lookup
  const { sha256 } = await import("@/lib/crypto");
  const hash = sha256(fullKey);
  const key = await db.merchantApiKey.findUnique({ where: { keyHash: hash } });
  if (!key || !key.isActive) {
    return {
      key: null,
      response: NextResponse.json(
        { error: "Invalid or deactivated API key." },
        { status: 401 },
      ),
    };
  }
  if (key.expiresAt && key.expiresAt < new Date()) {
    return {
      key: null,
      response: NextResponse.json(
        { error: "API key has expired." },
        { status: 401 },
      ),
    };
  }
  // IP allowlist (if set)
  if (key.allowedIps) {
    try {
      const allowed: string[] = JSON.parse(key.allowedIps);
      if (allowed.length > 0) {
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
        if (!allowed.includes(ip) && !allowed.includes("0.0.0.0/0")) {
          return {
            key: null,
            response: NextResponse.json(
              { error: `IP ${ip} is not allowed for this key.` },
              { status: 403 },
            ),
          };
        }
      }
    } catch {
      // ignore malformed IP list
    }
  }
  return { key, response: null };
}

/** Bump total_requests + last_used_at for a merchant key */
export async function touchMerchantKey(keyId: string) {
  try {
    await db.merchantApiKey.update({
      where: { id: keyId },
      data: {
        totalRequests: { increment: 1 },
        lastUsedAt: new Date(),
      },
    });
  } catch {
    // non-fatal
  }
}
