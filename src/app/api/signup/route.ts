import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { issueAuthCookie } from "@/lib/session";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  recordSystemLog,
  extractSupremeRequestMeta,
} from "@/lib/supreme-auth";

/**
 * POST /api/signup
 *
 * LogicPay business onboarding endpoint. Creates a new Tenant + the first
 * TenantAdmin in a single transaction, records a SystemAccessLog entry,
 * fires a Telegram welcome message (best-effort), and issues a session
 * cookie (reuses the existing `gw_auth` cookie from src/lib/session.ts).
 *
 * Request body:
 *   {
 *     businessName, industry, websiteUrl?, contactPhone, businessSlug,
 *     fullName, email, password,
 *     telegramBotToken, telegramChatId
 *   }
 *
 * Response (200):
 *   {
 *     tenant: { id, businessName, businessSlug },
 *     admin:  { id, email, name },
 *     session: "issued"
 *   }
 *
 * Error responses:
 *   422 — missing/invalid fields
 *   409 — email or slug already taken
 *   500 — unexpected server error
 */

const SLUG_RE = /^[a-z0-9-]{3,50}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEGRAM_ID_RE = /^\d{5,15}$/;

interface SignupBody {
  businessName?: unknown;
  industry?: unknown;
  websiteUrl?: unknown;
  contactPhone?: unknown;
  businessSlug?: unknown;
  fullName?: unknown;
  email?: unknown;
  password?: unknown;
  telegramBotToken?: unknown;
  telegramChatId?: unknown;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function passwordMeetsRules(pw: string): boolean {
  return (
    pw.length >= 12 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw) &&
    /[^A-Za-z0-9]/.test(pw)
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as SignupBody;

    // ---- parse + normalize ----
    const businessName = isNonEmptyString(body.businessName)
      ? body.businessName.trim()
      : "";
    const industry = isNonEmptyString(body.industry)
      ? body.industry.trim()
      : "";
    const websiteUrl =
      typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    const contactPhone = isNonEmptyString(body.contactPhone)
      ? body.contactPhone.trim()
      : "";
    const businessSlug = isNonEmptyString(body.businessSlug)
      ? body.businessSlug.trim()
      : "";
    const fullName = isNonEmptyString(body.fullName)
      ? body.fullName.trim()
      : "";
    const email = isNonEmptyString(body.email)
      ? body.email.trim().toLowerCase()
      : "";
    const password = typeof body.password === "string" ? body.password : "";
    const telegramBotToken = isNonEmptyString(body.telegramBotToken)
      ? body.telegramBotToken.trim()
      : "";
    const telegramChatId = isNonEmptyString(body.telegramChatId)
      ? body.telegramChatId.trim()
      : "";

    // ---- validate required fields ----
    if (
      !businessName ||
      !industry ||
      !contactPhone ||
      !businessSlug ||
      !fullName ||
      !email ||
      !password ||
      !telegramBotToken ||
      !telegramChatId
    ) {
      return NextResponse.json(
        { error: "All required fields must be provided." },
        { status: 422 },
      );
    }
    if (!SLUG_RE.test(businessSlug)) {
      return NextResponse.json(
        {
          error:
            "Gateway slug must be 3–50 lowercase letters, numbers, or dashes.",
        },
        { status: 422 },
      );
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "A valid work email address is required." },
        { status: 422 },
      );
    }
    if (!passwordMeetsRules(password)) {
      return NextResponse.json(
        {
          error:
            "Password must be at least 12 characters with one uppercase, one lowercase, one number, and one symbol.",
        },
        { status: 422 },
      );
    }
    if (!TELEGRAM_ID_RE.test(telegramChatId)) {
      return NextResponse.json(
        { error: "Telegram Chat ID must be 5–15 digits." },
        { status: 422 },
      );
    }
    const phoneDigits = contactPhone.replace(/\D/g, "");
    if (phoneDigits.length < 11) {
      return NextResponse.json(
        { error: "Contact phone must contain at least 11 digits." },
        { status: 422 },
      );
    }

    // ---- uniqueness checks (outside transaction for fast fail) ----
    const existingAdmin = await db.tenantAdmin.findUnique({
      where: { email },
    });
    if (existingAdmin) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 },
      );
    }
    const existingTenant = await db.tenant.findUnique({
      where: { businessSlug },
    });
    if (existingTenant) {
      return NextResponse.json(
        {
          error: "This gateway slug is already taken. Please choose another.",
        },
        { status: 409 },
      );
    }

    // ---- hash password (bcrypt cost 12 via src/lib/crypto.ts) ----
    const hashedPassword = hashPassword(password);

    // ---- create Tenant + TenantAdmin in a single transaction ----
    const { tenant, admin } = await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          businessName,
          businessSlug,
          industry,
          websiteUrl: websiteUrl || null,
          // Tenant.contactEmail is @unique — use the admin's work email.
          contactEmail: email,
          contactPhone,
          telegramBotToken,
          telegramChatId,
          // The tenant successfully sent + received a test message in step 3,
          // so we mark Telegram as verified up-front.
          telegramVerified: true,
          subscriptionTier: "FREE",
          isActive: true,
        },
      });
      const admin = await tx.tenantAdmin.create({
        data: {
          tenantId: tenant.id,
          fullName,
          email,
          hashedPassword,
        },
      });
      return { tenant, admin };
    });

    // ---- record a SystemAccessLog entry ----
    const meta = extractSupremeRequestMeta(req);
    await recordSystemLog({
      actorType: "TENANT_ADMIN",
      actorId: admin.id,
      actorLabel: email,
      action: "TENANT_REGISTERED",
      actionCategory: "TENANT_MGMT",
      description: "New tenant registered",
      targetTenantId: tenant.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestPath: meta.requestPath,
      success: true,
    });

    // ---- send Telegram welcome message (best-effort) ----
    try {
      await sendTelegramMessage(
        telegramBotToken,
        telegramChatId,
        `🎉 Welcome to LogicPay, ${businessName}! Your gateway is ready. Dashboard: /dashboard. Download the Android app to go live.`,
      );
    } catch (e) {
      console.error("[signup] telegram welcome failed:", e);
    }

    // ---- issue session cookie (reuse the existing gw_auth cookie) ----
    // We sign a JWT-like HMAC payload that stores the tenant admin's id,
    // email, and name. Existing auth-guard code reads this cookie.
    await issueAuthCookie({
      adminId: admin.id,
      email: admin.email,
      name: admin.fullName,
    });

    return NextResponse.json({
      tenant: {
        id: tenant.id,
        businessName: tenant.businessName,
        businessSlug: tenant.businessSlug,
      },
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.fullName,
      },
      session: "issued",
    });
  } catch (e: any) {
    console.error("[signup] failed:", e);
    return NextResponse.json(
      { error: e?.message || "Signup failed." },
      { status: 500 },
    );
  }
}
