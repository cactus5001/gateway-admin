#!/bin/bash
# =============================================================================
# LogicPay VPS Build Fix — ONE-CLICK
# Adds the missing src/components/gateway/views/signup-view.tsx that commit
# e07255b forgot to include, then commits, pushes, and redeploys via Coolify.
#
# USAGE:  bash fix-logicpay-signup.sh
# Run as root on the VPS (148.230.99.156). Auto-locates the LogicPay repo.
# =============================================================================
set -euo pipefail

COOLIFY_URL="http://localhost:8000"
API_TOKEN="7|w06cfJSsVwb3nDSlD4FzwudmLhoF63T7I5ShFfrp4bb9cc6f"
APP_UUID="ox14fraoz9zrhlt7wpktowsk"
AUTH="Authorization: Bearer $API_TOKEN"

echo "============================================================"
echo "LogicPay VPS Build Fix — missing signup-view.tsx"
echo "============================================================"

# ---- Step 1: Locate the LogicPay git repo ----
echo ""
echo "[1/6] Locating LogicPay git repo..."
REPO_DIR=""
for candidate in \
  /data/coolify/applications/$APP_UUID \
  /var/www/logicpay \
  /root/logicpay \
  /home/*/logicpay \
  /opt/logicpay; do
  if [ -d "$candidate/.git" ]; then
    REPO_DIR="$candidate"
    break
  fi
done
if [ -z "$REPO_DIR" ]; then
  echo "  Could not auto-locate. Enter the absolute path to the LogicPay git repo root:"
  read -r REPO_DIR
fi
if [ ! -d "$REPO_DIR/.git" ]; then
  echo "  ERROR: '$REPO_DIR' is not a git repository."
  exit 1
fi
echo "  Found repo: $REPO_DIR"

# ---- Step 2: Write the missing file ----
echo ""
echo "[2/6] Writing src/components/gateway/views/signup-view.tsx (1,024 lines)..."
cd "$REPO_DIR"
mkdir -p src/components/gateway/views
cat > src/components/gateway/views/signup-view.tsx <<'SIGNUP_VIEW_EOF_9f3a7c2e'
"use client";

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  Check,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Phone,
  Rocket,
  Send,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { LogicPayFullLogo } from "../logo";
import { useAppStore } from "@/lib/stores/app-store";

/* ============================================================
   SignupView — LogicPay business onboarding (4 steps).

   ① Business Profile  ② Admin Account  ③ Telegram 2FA  ④ Confirm & Launch
   On submit: POSTs to /api/signup, then transitions the user into
   the tenant dashboard via the app store (`setView("overview")`).
   ============================================================ */

interface SignupData {
  // Step 1 — business
  businessName: string;
  industry: string;
  websiteUrl: string;
  contactPhone: string;
  businessSlug: string;
  slugEdited: boolean;
  // Step 2 — admin
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  // Step 3 — telegram
  telegramBotToken: string;
  telegramChatId: string;
}

const STEPS = [
  "Business Profile",
  "Admin Account",
  "Telegram 2FA",
  "Confirm & Launch",
] as const;

const INDUSTRIES = [
  "E-commerce",
  "Freelance",
  "SaaS",
  "Marketplace",
  "Agency",
  "Other",
] as const;

const SLUG_RE = /^[a-z0-9-]{3,50}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TELEGRAM_ID_RE = /^\d{5,15}$/;

/* ---------- helpers ---------- */

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

function checkPasswordRules(pw: string) {
  return {
    length: pw.length >= 12,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
}

type PasswordScore = 0 | 1 | 2 | 3 | 4;

function scorePassword(pw: string): { score: PasswordScore; label: string } {
  if (!pw) return { score: 0, label: "—" };
  const rules = checkPasswordRules(pw);
  const satisfied = Object.values(rules).filter(Boolean).length;
  const score = Math.min(4, satisfied) as PasswordScore;
  const labels = ["Weak", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score] };
}

const STRENGTH_COLORS = ["#EF4444", "#EF4444", "#EAB308", "#3B82F6", "#22C55E"];

/* ---------- sub-components ---------- */

function PasswordStrengthMeter({ password }: { password: string }) {
  const { score, label } = scorePassword(password);
  return (
    <div className="mt-2">
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-1.5 flex-1 rounded-full transition-all"
            style={{
              backgroundColor:
                i < score ? STRENGTH_COLORS[score] : "#1E1E1E",
            }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Password strength</span>
        <span
          className="font-medium"
          style={{
            color: password ? STRENGTH_COLORS[score] : "#7A7A7A",
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

function PasswordRulesChecklist({ password }: { password: string }) {
  const rules = useMemo(() => checkPasswordRules(password), [password]);
  const items: { key: string; label: string; ok: boolean }[] = [
    { key: "length", label: "At least 12 characters", ok: rules.length },
    { key: "upper", label: "One uppercase letter (A–Z)", ok: rules.upper },
    { key: "lower", label: "One lowercase letter (a–z)", ok: rules.lower },
    { key: "number", label: "One number (0–9)", ok: rules.number },
    { key: "symbol", label: "One symbol (!@#$…)", ok: rules.symbol },
  ];
  return (
    <ul className="mt-2 grid gap-1 text-xs">
      {items.map((it) => (
        <li
          key={it.key}
          className={`flex items-center gap-2 ${
            it.ok ? "text-success" : "text-muted-foreground"
          }`}
        >
          <span
            className="inline-flex size-4 items-center justify-center rounded-full"
            style={{
              backgroundColor: it.ok
                ? "rgba(34, 197, 94, 0.15)"
                : "rgba(122, 122, 122, 0.10)",
              color: it.ok ? "#22C55E" : "#7A7A7A",
            }}
          >
            {it.ok ? (
              <Check className="size-3" />
            ) : (
              <X className="size-3" />
            )}
          </span>
          {it.label}
        </li>
      ))}
    </ul>
  );
}

function ProgressIndicator({ step }: { step: number }) {
  // 7-column grid: circle, line, circle, line, circle, line, circle.
  // Circles use auto width; lines take equal share of remaining space.
  return (
    <div
      className="grid items-start"
      style={{
        gridTemplateColumns: "auto 1fr auto 1fr auto 1fr auto",
      }}
    >
      {STEPS.flatMap((label, i) => {
        const filled = i < step;
        const current = i === step;
        const isLast = i === STEPS.length - 1;
        const elements: JSX.Element[] = [
          <div
            key={`c-${i}`}
            className="flex flex-col items-center gap-1.5"
          >
            <div
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium transition-all ${
                filled
                  ? "cta-gradient-bg text-white"
                  : current
                    ? "border-2 border-foreground bg-transparent text-foreground"
                    : "bg-[#1E1E1E] text-muted-foreground/60"
              }`}
            >
              {filled ? (
                <Check className="size-4" />
              ) : current ? (
                <motion.span
                  animate={{ scale: [1, 1.18, 1] }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  {i + 1}
                </motion.span>
              ) : (
                <span>{i + 1}</span>
              )}
              {current && (
                <span
                  aria-hidden
                  className="absolute -inset-1 rounded-full border border-foreground/30 animate-pulse"
                />
              )}
            </div>
            <span
              className={`text-[10px] uppercase tracking-wider text-center transition-colors ${
                current
                  ? "text-foreground font-medium"
                  : filled
                    ? "text-[#00D4AA]"
                    : "text-muted-foreground/60"
              }`}
            >
              {label}
            </span>
          </div>,
        ];
        if (!isLast) {
          elements.push(
            <div
              key={`l-${i}`}
              className={`mt-4 h-0.5 mx-2 rounded-full transition-colors ${
                i < step ? "bg-[#00D4AA]" : "bg-border"
              }`}
            />,
          );
        }
        return elements;
      })}
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-foreground text-right break-all">{value}</dd>
    </div>
  );
}

/* ============================================================
   Main component
   ============================================================ */

export function SignupView() {
  const setView = useAppStore((s) => s.setView);
  const setAdmin = useAppStore((s) => s.setAdmin);
  const setSetupCompleted = useAppStore((s) => s.setSetupCompleted);
  const setBootstrapped = useAppStore((s) => s.setBootstrapped);

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [submitting, setSubmitting] = useState(false);
  const [agreed, setAgreed] = useState(false);

  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [testState, setTestState] = useState<{
    status: "idle" | "loading" | "ok" | "err";
    msg?: string;
  }>({ status: "idle" });

  const [data, setData] = useState<SignupData>({
    businessName: "",
    industry: "",
    websiteUrl: "",
    contactPhone: "",
    businessSlug: "",
    slugEdited: false,
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    telegramBotToken: "",
    telegramChatId: "",
  });

  function update<K extends keyof SignupData>(key: K, value: SignupData[K]) {
    setData((d) => ({ ...d, [key]: value }));
  }

  function onBusinessNameChange(value: string) {
    setData((d) => {
      const next: SignupData = { ...d, businessName: value };
      if (!d.slugEdited) {
        next.businessSlug = generateSlug(value);
      }
      return next;
    });
  }

  function onSlugEdit(value: string) {
    const cleaned = value
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 50);
    setData((d) => ({ ...d, businessSlug: cleaned, slugEdited: true }));
  }

  /* ---------- step validation ---------- */

  const step1Valid = useMemo(() => {
    const phoneDigits = data.contactPhone.replace(/\D/g, "");
    return (
      data.businessName.trim().length >= 2 &&
      !!data.industry &&
      phoneDigits.length >= 11 &&
      SLUG_RE.test(data.businessSlug)
    );
  }, [data.businessName, data.industry, data.contactPhone, data.businessSlug]);

  const passwordRules = useMemo(
    () => checkPasswordRules(data.password),
    [data.password],
  );
  const allRulesSatisfied = Object.values(passwordRules).every(Boolean);

  const step2Valid = useMemo(() => {
    return (
      data.fullName.trim().length >= 2 &&
      EMAIL_RE.test(data.email) &&
      allRulesSatisfied &&
      data.password.length > 0 &&
      data.password === data.confirmPassword
    );
  }, [
    data.fullName,
    data.email,
    data.password,
    data.confirmPassword,
    allRulesSatisfied,
  ]);

  // Step 3 requires a successful Telegram test.
  const step3Valid = testState.status === "ok";

  /* ---------- navigation ---------- */

  function goNext() {
    if (step >= 3) return;
    setDirection(1);
    setStep((s) => s + 1);
  }
  function goBack() {
    if (step <= 0) return;
    setDirection(-1);
    setStep((s) => s - 1);
  }

  /* ---------- telegram test ---------- */

  async function sendTestMessage() {
    setTestState({ status: "loading" });
    try {
      const res = await fetch("/api/signup/telegram-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: data.telegramBotToken,
          chatId: data.telegramChatId,
          businessName: data.businessName || "there",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (json.success) {
        setTestState({
          status: "ok",
          msg: "Test message delivered! Check your Telegram.",
        });
        toast.success("Telegram 2FA verified.");
      } else {
        setTestState({
          status: "err",
          msg: json.error || "Telegram API error.",
        });
      }
    } catch (e: any) {
      setTestState({
        status: "err",
        msg: e?.message || "Network error.",
      });
    }
  }

  /* ---------- final submit ---------- */

  async function launch() {
    if (!agreed) {
      toast.error("Please accept the Terms of Service to continue.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: data.businessName.trim(),
          industry: data.industry,
          websiteUrl: data.websiteUrl.trim() || undefined,
          contactPhone: data.contactPhone.trim(),
          businessSlug: data.businessSlug,
          fullName: data.fullName.trim(),
          email: data.email.trim().toLowerCase(),
          password: data.password,
          telegramBotToken: data.telegramBotToken.trim(),
          telegramChatId: data.telegramChatId.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        admin?: { id?: string; email?: string; name?: string };
      };
      if (!res.ok) {
        toast.error(json.error || "Signup failed.");
        return;
      }
      // Successfully registered — enter the dashboard.
      setAdmin({
        id: json.admin?.id ?? "",
        email: json.admin?.email ?? data.email,
        name: json.admin?.name ?? data.fullName,
      });
      setSetupCompleted(true);
      setBootstrapped(true);
      setView("overview");
      toast.success("Gateway launched! Welcome to LogicPay.");
    } catch (e: any) {
      toast.error(e?.message || "Network error during signup.");
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------- derived button states ---------- */
  const nextDisabled =
    (step === 0 && !step1Valid) ||
    (step === 1 && !step2Valid) ||
    (step === 2 && !step3Valid);

  /* ============================================================
     Render
     ============================================================ */

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background">
      {/* Background grid + glow */}
      <div className="data-grid pointer-events-none absolute inset-0 opacity-50" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/4 size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00D4AA]/5 blur-3xl"
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

      {/* Back-to-home link */}
      <button
        type="button"
        onClick={() => setView("landing")}
        className="absolute left-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="size-3.5" />
        Back to home
      </button>

      <div className="relative flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-[480px]">
          {/* Logo + heading */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <LogicPayFullLogo className="mb-4" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Launch your gateway
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Onboard your business on LogicPay in four quick steps.
            </p>
          </motion.div>

          {/* Card */}
          <div className="bg-card border border-border rounded-xl p-6 sm:p-8 shadow-2xl">
            <ProgressIndicator step={step} />

            <div className="my-6 h-px bg-border" />

            <AnimatePresence mode="wait" custom={direction}>
              {/* ---------- Step 1: Business Profile ---------- */}
              {step === 0 && (
                <motion.div
                  key="step0"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 24 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -24 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="businessName">
                      Business / Organization Name *
                    </Label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="businessName"
                        placeholder="Acme Corp"
                        className="pl-9"
                        value={data.businessName}
                        onChange={(e) =>
                          onBusinessNameChange(e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="industry">Industry / Sector *</Label>
                    <Select
                      value={data.industry}
                      onValueChange={(v) => update("industry", v)}
                    >
                      <SelectTrigger id="industry" className="w-full">
                        <SelectValue placeholder="Select an industry" />
                      </SelectTrigger>
                      <SelectContent>
                        {INDUSTRIES.map((ind) => (
                          <SelectItem key={ind} value={ind}>
                            {ind}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="website">Business Website</Label>
                    <div className="relative">
                      <Globe className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="website"
                        type="url"
                        placeholder="https://acme.com"
                        className="pl-9"
                        value={data.websiteUrl}
                        onChange={(e) =>
                          update("websiteUrl", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Contact Phone Number *</Label>
                    <div className="relative flex">
                      <div className="inline-flex items-center rounded-l-md border border-r-0 border-input bg-secondary px-3 text-sm text-muted-foreground">
                        +880
                      </div>
                      <div className="relative flex-1">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="phone"
                          type="tel"
                          inputMode="tel"
                          placeholder="1XXXXXXXXX"
                          className="rounded-l-none pl-9"
                          value={data.contactPhone}
                          onChange={(e) =>
                            update("contactPhone", e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Your Gateway URL</Label>
                    <div className="flex items-center gap-1 rounded-md border border-input bg-secondary/40 px-3 py-2 text-sm">
                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                        logicpay.com/gw/
                      </span>
                      <input
                        type="text"
                        className="min-w-0 flex-1 bg-transparent font-mono text-sm text-foreground outline-none"
                        value={data.businessSlug}
                        onChange={(e) => onSlugEdit(e.target.value)}
                        placeholder="acme-corp"
                        aria-label="Gateway slug"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Lowercase letters, numbers, and dashes only. 3–50
                      characters. You can edit this if you don&apos;t like the
                      auto-generated value.
                    </p>
                  </div>
                </motion.div>
              )}

              {/* ---------- Step 2: Admin Account ---------- */}
              {step === 1 && (
                <motion.div
                  key="step1"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 24 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -24 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Your Full Name *</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="fullName"
                        autoComplete="name"
                        placeholder="Karim Rahman"
                        className="pl-9"
                        value={data.fullName}
                        onChange={(e) =>
                          update("fullName", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Work Email Address *</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@acme.com"
                        className="pl-9"
                        value={data.email}
                        onChange={(e) => update("email", e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Password *</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        className="pl-9 pr-9"
                        value={data.password}
                        onChange={(e) =>
                          update("password", e.target.value)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                        aria-label={
                          showPw ? "Hide password" : "Show password"
                        }
                      >
                        {showPw ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                    <PasswordStrengthMeter password={data.password} />
                    <PasswordRulesChecklist password={data.password} />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">
                      Confirm Password *
                    </Label>
                    <div className="relative">
                      <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        type={showConfirmPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        className="pl-9 pr-9"
                        value={data.confirmPassword}
                        onChange={(e) =>
                          update("confirmPassword", e.target.value)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                        aria-label={
                          showConfirmPw
                            ? "Hide password"
                            : "Show password"
                        }
                      >
                        {showConfirmPw ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                    {data.confirmPassword.length > 0 && (
                      <p
                        className={`text-xs ${
                          data.confirmPassword === data.password
                            ? "text-success"
                            : "text-error"
                        }`}
                      >
                        {data.confirmPassword === data.password
                          ? "✓ Passwords match"
                          : "✗ Passwords do not match"}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ---------- Step 3: Telegram 2FA ---------- */}
              {step === 2 && (
                <motion.div
                  key="step2"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 24 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -24 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div
                    className="rounded-md border border-border bg-secondary/30 p-3"
                    style={{
                      borderLeftColor: "#00D4AA",
                      borderLeftWidth: "2px",
                    }}
                  >
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <span aria-hidden>🔐</span>
                      Secure Your Gateway with Telegram 2FA
                    </p>
                    <ol className="mt-2 list-inside list-decimal space-y-1 text-xs text-muted-foreground">
                      <li>
                        Open{" "}
                        <span className="text-mono text-foreground">
                          @BotFather
                        </span>{" "}
                        on Telegram, send{" "}
                        <span className="text-mono">/newbot</span>, and copy
                        the bot token.
                      </li>
                      <li>
                        Open{" "}
                        <span className="text-mono text-foreground">
                          @userinfobot
                        </span>{" "}
                        and send{" "}
                        <span className="text-mono">/start</span> — it
                        replies with your numeric User ID.
                      </li>
                      <li>
                        Send your new bot a single message so it can DM you
                        back, then paste both values below.
                      </li>
                    </ol>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="botToken">Telegram Bot Token *</Label>
                    <div className="relative">
                      <Bot className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="botToken"
                        autoComplete="off"
                        placeholder="123456789:ABCdefGHIjkl..."
                        className="pl-9 font-mono text-xs"
                        value={data.telegramBotToken}
                        onChange={(e) =>
                          update("telegramBotToken", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="telegramChatId">
                      Your Telegram User ID *
                    </Label>
                    <Input
                      id="telegramChatId"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 987654321"
                      className="font-mono text-sm"
                      value={data.telegramChatId}
                      onChange={(e) =>
                        update("telegramChatId", e.target.value)
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={sendTestMessage}
                      disabled={
                        testState.status === "loading" ||
                        data.telegramBotToken.trim().length < 10 ||
                        !TELEGRAM_ID_RE.test(data.telegramChatId.trim())
                      }
                    >
                      {testState.status === "loading" ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Send className="size-3.5" />
                      )}
                      {testState.status === "loading"
                        ? "Sending…"
                        : "Send Test Message →"}
                    </Button>
                    {testState.status === "ok" && (
                      <p className="text-xs text-success">
                        ✅ {testState.msg}
                      </p>
                    )}
                    {testState.status === "err" && (
                      <p className="text-xs text-error">
                        ❌ Failed: {testState.msg}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ---------- Step 4: Review & Confirm ---------- */}
              {step === 3 && (
                <motion.div
                  key="step3"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 24 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -24 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <p className="text-sm text-muted-foreground">
                    Review your gateway details before launching. You won&apos;t
                    be able to change the slug or email later without contacting
                    support.
                  </p>

                  <dl className="card-lift space-y-2 rounded-md border border-border bg-secondary/30 p-4 text-sm">
                    <ReviewRow
                      label="Business Name"
                      value={data.businessName}
                    />
                    <ReviewRow label="Industry" value={data.industry} />
                    <ReviewRow
                      label="Gateway Slug"
                      value={`/gw/${data.businessSlug}`}
                    />
                    <ReviewRow
                      label="Contact Phone"
                      value={`+880 ${data.contactPhone}`}
                    />
                    {data.websiteUrl && (
                      <ReviewRow
                        label="Website"
                        value={data.websiteUrl}
                      />
                    )}
                    <div className="my-2 h-px bg-border" />
                    <ReviewRow label="Admin Name" value={data.fullName} />
                    <ReviewRow label="Admin Email" value={data.email} />
                    <ReviewRow
                      label="Password"
                      value={"●".repeat(10)}
                    />
                    <div className="my-2 h-px bg-border" />
                    <ReviewRow
                      label="Telegram Bot"
                      value={`${data.telegramBotToken.slice(0, 12)}…`}
                    />
                    <ReviewRow
                      label="Telegram ID"
                      value={data.telegramChatId}
                    />
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">2FA Status</dt>
                      <dd className="text-success">✅ Verified</dd>
                    </div>
                  </dl>

                  <label
                    htmlFor="agree"
                    className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-secondary/20 p-3"
                  >
                    <Checkbox
                      id="agree"
                      checked={agreed}
                      onCheckedChange={(v) => setAgreed(v === true)}
                      className="mt-0.5"
                    />
                    <span className="text-xs text-muted-foreground">
                      I agree to LogicPay&apos;s{" "}
                      <span className="text-foreground underline">
                        Terms of Service
                      </span>{" "}
                      and{" "}
                      <span className="text-foreground underline">
                        Privacy Policy
                      </span>
                      .
                    </span>
                  </label>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Navigation buttons */}
            <div className="mt-6 flex items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={step === 0 || submitting}
                onClick={goBack}
              >
                <ArrowLeft className="size-3.5" />
                Back
              </Button>
              {step < 3 ? (
                <Button
                  size="sm"
                  className="cta-gradient-bg text-white"
                  disabled={nextDisabled}
                  onClick={goNext}
                >
                  Next
                  <ArrowRight className="size-3.5" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="cta-gradient-bg text-white"
                  disabled={!agreed || submitting}
                  onClick={launch}
                >
                  {submitting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Rocket className="size-3.5" />
                  )}
                  Launch My Gateway
                </Button>
              )}
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-muted-foreground">
            Multi-tenant gateway · bcrypt cost-12 · Telegram-verified
          </p>
        </div>
      </div>
    </div>
  );
}

SIGNUP_VIEW_EOF_9f3a7c2e

LINES=$(wc -l < src/components/gateway/views/signup-view.tsx)
echo "  Written: $LINES lines"
if [ "$LINES" -lt 900 ]; then
  echo "  ERROR: file looks truncated (expected ~1024 lines, got $LINES). Aborting."
  exit 1
fi

# ---- Step 3: Commit & push ----
echo ""
echo "[3/6] Committing & pushing..."
git add src/components/gateway/views/signup-view.tsx
if git diff --cached --quiet; then
  echo "  No changes (file already present and identical). Pulling latest & continuing."
  git pull --rebase origin "$(git rev-parse --abbrev-ref HEAD)" 2>&1 | sed 's/^/  /' || true
else
  git commit -m "fix: add missing signup-view.tsx (resolves e07255b build break)" 2>&1 | sed 's/^/  /'
  if git remote get-url origin >/dev/null 2>&1; then
    git push origin HEAD 2>&1 | sed 's/^/  /' || echo "  (push failed — you may need to push manually)"
  else
    echo "  No 'origin' remote — push manually after this script."
  fi
fi

# ---- Step 4: Trigger Coolify redeploy ----
echo ""
echo "[4/6] Triggering Coolify redeploy..."
DEPLOY_RESP=$(curl -sS -X POST "$COOLIFY_URL/api/v1/applications/$APP_UUID/start" \
    -H "$AUTH" -H "Content-Type: application/json" 2>&1 || echo "{}")
echo "  Response: $DEPLOY_RESP"
DEPLOY_UUID=$(echo "$DEPLOY_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('deployment_uuid',''))" 2>/dev/null || echo "")
if [ -z "$DEPLOY_UUID" ]; then
  echo "  Could not get deployment UUID. Trigger redeploy manually in Coolify UI, then re-run this script's monitor step."
  exit 0
fi
echo "  Deployment UUID: $DEPLOY_UUID"

# ---- Step 5: Monitor build (up to 8 min) ----
echo ""
echo "[5/6] Monitoring build (max 8 minutes, polling every 15s)..."
START_TIME=$(date +%s)
MAX_WAIT=480
FINAL_STATUS="unknown"
for i in $(seq 1 32); do
  sleep 15
  ELAPSED=$(($(date +%s) - START_TIME))
  STATUS_RESP=$(curl -sS "$COOLIFY_URL/api/v1/deployments/$DEPLOY_UUID" -H "$AUTH" 2>/dev/null || echo "{}")
  STATUS=$(echo "$STATUS_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null || echo "unknown")
  echo "  [${ELAPSED}s] Status: $STATUS"
  if [ "$STATUS" = "successful" ] || [ "$STATUS" = "failed" ]; then
    FINAL_STATUS="$STATUS"
    break
  fi
  if [ "$ELAPSED" -ge "$MAX_WAIT" ]; then
    FINAL_STATUS="timeout"
    break
  fi
done

# ---- Step 6: Health check + report ----
echo ""
echo "[6/6] Health check..."
HTTP_CODE=$(curl -sS -o /dev/null -w "%{http_code}" --max-time 10 "https://logicpay.org/" 2>/dev/null || echo "000")
echo "  https://logicpay.org -> HTTP $HTTP_CODE"

echo ""
echo "============================================================"
echo "RESULT: $(echo "$FINAL_STATUS" | tr '[:lower:]' '[:upper:]')"
echo "============================================================"
if [ "$FINAL_STATUS" = "successful" ]; then
  echo "✓ LogicPay redeployed successfully."
  echo "  URL:      https://logicpay.org"
  echo "  Signup:   click 'Start Building Free' -> 4-step wizard"
  echo "  Supreme:  login -> 'Supreme Admin' -> logicpay_root / LogicPayRoot@2026"
else
  echo "✗ Deploy did not finish as 'successful'. Check Coolify deployment logs:"
  echo "  curl -sS '$COOLIFY_URL/api/v1/deployments/$DEPLOY_UUID' -H '$AUTH' | python3 -m json.tool"
fi
