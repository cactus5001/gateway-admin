"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { GatewayLogo } from "../logo";
import { useAppStore } from "@/lib/stores/app-store";

interface SetupData {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  telegramBotToken: string;
  telegramUserId: string;
}

const STEPS = ["Identity", "Security", "Telegram 2FA", "Review"];

/* ---------- Live entropy-based password strength meter ---------- */
function scorePassword(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: "—" };
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  const score = Math.min(s, 4) as 0 | 1 | 2 | 3 | 4;
  const labels = ["Weak", "Weak", "Fair", "Good", "Strong"];
  if (pw.length < 10) return { score: Math.min(score, 1) as 0 | 1, label: "Weak" };
  return { score, label: labels[score] };
}

const STRENGTH_COLORS = ["#EF4444", "#EF4444", "#EAB308", "#3B82F6", "#22C55E"];

function StrengthMeter({ password }: { password: string }) {
  const { score, label } = scorePassword(password);
  return (
    <div className="mt-2">
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-1.5 flex-1 rounded-full transition-all"
            style={{
              backgroundColor: i < score ? STRENGTH_COLORS[score] : "#222222",
            }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Password strength</span>
        <span
          className="font-medium"
          style={{ color: password ? STRENGTH_COLORS[score] : "#888888" }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

/* ---------- Live entropy indicator (animated bar) ---------- */
function EntropyIndicator({ password }: { password: string }) {
  // Rough Shannon entropy estimate in bits
  let charset = 0;
  if (/[a-z]/.test(password)) charset += 26;
  if (/[A-Z]/.test(password)) charset += 26;
  if (/\d/.test(password)) charset += 10;
  if (/[^A-Za-z0-9]/.test(password)) charset += 32;
  const entropy = password && charset > 0
    ? Math.round(password.length * Math.log2(charset))
    : 0;
  // Cap visual at 100 bits
  const pct = Math.min(100, (entropy / 100) * 100);
  const tone =
    entropy >= 80
      ? "rgba(34, 197, 94, 0.8)"
      : entropy >= 50
        ? "rgba(234, 179, 8, 0.8)"
        : "rgba(239, 68, 68, 0.8)";
  return (
    <div className="mt-2">
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span className="uppercase tracking-wider">Entropy</span>
        <span className="text-mono">
          {entropy > 0 ? `${entropy} bits` : "—"}
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-secondary/60">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: tone }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 200, damping: 28 }}
        />
      </div>
    </div>
  );
}

export function SetupWizard({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<SetupData>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    telegramBotToken: "",
    telegramUserId: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [testState, setTestState] = useState<
    { status: "idle" | "loading" | "ok" | "err"; msg?: string }
  >({ status: "idle" });
  const [showBotHelp, setShowBotHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);

  function goNext() {
    setDirection(1);
    setStep((s) => Math.min(3, s + 1));
  }
  function goBack() {
    setDirection(-1);
    setStep((s) => Math.max(0, s - 1));
  }

  const setPending2faEmail = useAppStore((s) => s.setPending2faEmail);
  const setPendingDevCode = useAppStore((s) => s.setPendingDevCode);
  const setView = useAppStore((s) => s.setView);

  const update = (k: keyof SetupData, v: string) =>
    setData((d) => ({ ...d, [k]: v }));

  const stepValid = (() => {
    if (step === 0)
      return (
        data.fullName.trim().length >= 2 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
      );
    if (step === 1) {
      const { score } = scorePassword(data.password);
      return (
        data.password.length >= 10 &&
        score >= 2 &&
        data.password === data.confirmPassword
      );
    }
    if (step === 2)
      return (
        data.telegramBotToken.trim().length > 10 &&
        /^\d{5,15}$/.test(data.telegramUserId.trim())
      );
    return true;
  })();

  async function sendTest() {
    setTestState({ status: "loading" });
    try {
      const res = await fetch("/api/auth/telegram-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: data.telegramBotToken,
          userId: data.telegramUserId,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setTestState({ status: "ok", msg: json.message || "Test message sent." });
      } else {
        setTestState({ status: "err", msg: json.error || "Telegram test failed." });
      }
    } catch (e: any) {
      setTestState({ status: "err", msg: e?.message || "Network error." });
    }
  }

  async function initialize() {
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: data.fullName,
          email: data.email,
          password: data.password,
          telegramBotToken: data.telegramBotToken,
          telegramUserId: data.telegramUserId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Setup failed.");
        return;
      }
      if (json.devCode) {
        setDevCode(json.devCode);
        setPendingDevCode(json.devCode);
        toast.warning(
          "Telegram couldn't deliver — your dev code is shown on screen.",
        );
      } else {
        setPendingDevCode(null);
        toast.success("System initialized. Check Telegram for your 2FA code.");
      }
      setPending2faEmail(json.admin?.email || data.email);
      setView("verify-2fa");
      onComplete();
    } catch (e: any) {
      toast.error(e?.message || "Setup failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background bg-grid">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      <div className="relative flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md">
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <GatewayLogo className="mb-4" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Initialize your gateway
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Set up the single-admin profile. This happens once.
            </p>
          </motion.div>

          <div className="glass-card shimmer-border relative overflow-hidden rounded-lg p-6">
            <div className="mb-6 flex items-center justify-between">
              {STEPS.map((label, i) => {
                const filled = i < step;
                const current = i === step;
                return (
                  <div
                    key={label}
                    className="flex flex-1 flex-col items-center gap-1.5"
                  >
                    <div
                      className={`relative flex h-7 w-7 items-center justify-center rounded-full border text-xs font-medium transition-all ${
                        filled
                          ? "border-success bg-success/10 text-success"
                          : current
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary text-muted-foreground"
                      } ${current ? "badge-pulse-glow" : ""}`}
                    >
                      {filled ? (
                        <Check className="size-3.5" />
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
                        <span className="opacity-50">{i + 1}</span>
                      )}
                      {current && (
                        <span
                          aria-hidden
                          className="absolute -right-1 -top-1 size-2 rounded-full bg-info animate-ping-soft"
                        />
                      )}
                    </div>
                    <span
                      className={`text-[10px] uppercase tracking-wider transition-colors ${
                        current
                          ? "text-foreground"
                          : filled
                            ? "text-success/80"
                            : "text-muted-foreground/60"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="-mx-6 mb-6 h-px bg-border" />

            <AnimatePresence mode="wait" custom={direction}>
              {step === 0 && (
                <motion.div
                  key="step0"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 16 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -16 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="fullName"
                        autoComplete="name"
                        placeholder="K. Rahman"
                        className="pl-9"
                        value={data.fullName}
                        onChange={(e) => update("fullName", e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="admin@gateway.local"
                        className="pl-9"
                        value={data.email}
                        onChange={(e) => update("email", e.target.value)}
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 1 && (
                <motion.div
                  key="step1"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 16 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -16 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 10 characters"
                        className="pl-9 pr-9"
                        value={data.password}
                        onChange={(e) => update("password", e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                        aria-label={showPw ? "Hide password" : "Show password"}
                      >
                        {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <StrengthMeter password={data.password} />
                    <EntropyIndicator password={data.password} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm">Confirm Password</Label>
                    <div className="relative">
                      <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="confirm"
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        className="pl-9"
                        value={data.confirmPassword}
                        onChange={(e) => update("confirmPassword", e.target.value)}
                      />
                    </div>
                    {data.confirmPassword.length > 0 &&
                      data.confirmPassword !== data.password && (
                        <p className="text-xs text-error">
                          Passwords do not match.
                        </p>
                      )}
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step2"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 16 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -16 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="botToken">Telegram Bot Token</Label>
                    <div className="relative">
                      <Bot className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="botToken"
                        autoComplete="off"
                        placeholder="123456789:ABCdefGHIjkl..."
                        className="pl-9 font-mono text-xs"
                        value={data.telegramBotToken}
                        onChange={(e) => update("telegramBotToken", e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="userId">Telegram User ID</Label>
                    <Input
                      id="userId"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 987654321"
                      className="font-mono text-sm"
                      value={data.telegramUserId}
                      onChange={(e) => update("telegramUserId", e.target.value)}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={sendTest}
                      disabled={
                        testState.status === "loading" ||
                        data.telegramBotToken.trim().length < 10 ||
                        !/^\d{5,15}$/.test(data.telegramUserId.trim())
                      }
                    >
                      {testState.status === "loading" ? (
                        <motion.span
                          animate={{ rotate: 360 }}
                          transition={{
                            duration: 1,
                            repeat: Infinity,
                            ease: "linear",
                          }}
                          className="inline-flex"
                        >
                          <Send className="size-3.5" />
                        </motion.span>
                      ) : (
                        <Send className="size-3.5" />
                      )}
                      {testState.status === "loading" ? "Sending…" : "Send Test Message"}
                    </Button>
                    {testState.status === "ok" && (
                      <span className="text-xs text-success">
                        ✓ {testState.msg}
                      </span>
                    )}
                    {testState.status === "err" && (
                      <span className="text-xs text-error">
                        ✕ {testState.msg}
                      </span>
                    )}
                  </div>

                  <Collapsible open={showBotHelp} onOpenChange={setShowBotHelp}>
                    <CollapsibleTrigger asChild>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <span>
                          How to create a Telegram bot &amp; get your User ID
                        </span>
                        <ChevronDown
                          className={`size-3.5 transition-transform ${showBotHelp ? "rotate-180" : ""}`}
                        />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-2 space-y-2 rounded-md border border-border bg-secondary/30 p-3 text-xs leading-relaxed text-muted-foreground">
                      <p>
                        <span className="text-foreground">1.</span> Open{" "}
                        <span className="text-mono text-foreground">@BotFather</span>{" "}
                        on Telegram, send{" "}
                        <span className="text-mono">/newbot</span>, follow the
                        prompts. You&apos;ll get a bot token.
                      </p>
                      <p>
                        <span className="text-foreground">2.</span> Open{" "}
                        <span className="text-mono text-foreground">@userinfobot</span>{" "}
                        and send <span className="text-mono">/start</span>. It
                        replies with your numeric User ID.
                      </p>
                      <p>
                        <span className="text-foreground">3.</span> Send your new
                        bot a single message so it can DM you back, then paste the
                        values above.
                      </p>
                      <p className="text-muted-foreground/70">
                        Sandbox note: if Telegram can&apos;t deliver from this
                        environment, the 2FA code will be shown in the UI instead.
                      </p>
                    </CollapsibleContent>
                  </Collapsible>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step3"
                  custom={direction}
                  initial={(d: number) => ({ opacity: 0, x: d * 16 })}
                  animate={{ opacity: 1, x: 0 }}
                  exit={(d: number) => ({ opacity: 0, x: d * -16 })}
                  transition={{ duration: 0.25 }}
                  className="space-y-3"
                >
                  <p className="text-sm text-muted-foreground">
                    Confirm the admin profile you&apos;re about to create.
                  </p>
                  <dl className="card-lift space-y-2 rounded-md border border-border bg-secondary/30 p-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Name</dt>
                      <dd className="text-foreground">{data.fullName}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Email</dt>
                      <dd className="text-mono text-xs text-foreground">
                        {data.email}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Password</dt>
                      <dd className="text-mono text-foreground">
                        {"•".repeat(12)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Bot token</dt>
                      <dd className="text-mono text-xs text-foreground">
                        {data.telegramBotToken.slice(0, 12)}…
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">User ID</dt>
                      <dd className="text-mono text-xs text-foreground">
                        {data.telegramUserId}
                      </dd>
                    </div>
                  </dl>

                  {devCode && (
                    <div className="rounded-md border border-warning/40 bg-warning/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-warning">
                        Sandbox dev code
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Telegram couldn&apos;t deliver. Use this 6-digit code on
                        the next screen:
                      </p>
                      <p className="mt-2 text-center text-3xl font-bold tracking-[0.4em] text-foreground text-mono">
                        {devCode}
                      </p>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-6 flex items-center justify-between">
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
                  disabled={!stepValid}
                  onClick={goNext}
                >
                  Continue
                  <ArrowRight className="size-3.5" />
                </Button>
              ) : (
                <Button size="sm" disabled={submitting} onClick={initialize}>
                  {submitting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="size-3.5" />
                  )}
                  Initialize System
                </Button>
              )}
            </div>
          </div>

          <p className="mt-6 text-center text-[11px] text-muted-foreground">
            Single-admin gateway · bcrypt cost-12 · HMAC-signed cookies
          </p>
        </div>
      </div>
    </div>
  );
}
