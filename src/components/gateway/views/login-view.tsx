"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ChevronDown,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { GatewayLogo } from "../logo";
import { useAppStore } from "@/lib/stores/app-store";

const REMEMBER_KEY = "gw-login-email";

export function LoginView({ onComplete }: { onComplete: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remember, setRemember] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [shake, setShake] = useState(0);

  const setPending2faEmail = useAppStore((s) => s.setPending2faEmail);
  const setPendingDevCode = useAppStore((s) => s.setPendingDevCode);
  const setView = useAppStore((s) => s.setView);

  // Hydrate saved email + remember preference on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      const rememberFlag = localStorage.getItem(REMEMBER_KEY + ":flag");
      if (saved) {
        setEmail(saved);
        setRemember(rememberFlag === "1");
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Login failed.");
        // Trigger shake animation
        setShake((s) => s + 1);
        return;
      }
      // Persist email if "Remember me" is checked
      try {
        if (remember) {
          localStorage.setItem(REMEMBER_KEY, email);
          localStorage.setItem(REMEMBER_KEY + ":flag", "1");
        } else {
          localStorage.removeItem(REMEMBER_KEY);
          localStorage.removeItem(REMEMBER_KEY + ":flag");
        }
      } catch {
        /* ignore */
      }
      if (json.devCode) {
        setDevCode(json.devCode);
        setPendingDevCode(json.devCode);
        toast.warning(
          "Telegram couldn't deliver — your dev code is shown below.",
        );
      } else {
        setPendingDevCode(null);
        toast.success("2FA code sent to your Telegram.");
      }
      setPending2faEmail(json.email || email);
      setView("verify-2fa");
      onComplete();
    } catch (e: any) {
      setError(e?.message || "Network error.");
      setShake((s) => s + 1);
    } finally {
      setSubmitting(false);
    }
  }

  function handleForgotPassword() {
    toast.info("Password reset requires admin access — contact your system administrator", {
      description: "Self-service reset is disabled in this deployment.",
    });
  }

  function fillDemoCreds() {
    setEmail("admin@gateway.local");
    setPassword("Admin@2026");
    setRemember(true);
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background">
      {/* Animated background grid */}
      <div className="data-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      {/* Soft radial glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 size-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-info/5 blur-3xl"
      />
      <div className="relative flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <GatewayLogo className="mb-4" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Sign in
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter your credentials. A 2FA code will follow on Telegram.
            </p>
          </motion.div>

          <motion.form
            onSubmit={submit}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="glass-card shimmer-border relative overflow-hidden rounded-lg p-6"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={shake}
                initial={shake > 0 ? { x: -8 } : false}
                animate={{ x: 0 }}
                transition={{
                  duration: 0.4,
                  type: "spring",
                  stiffness: 600,
                  damping: 18,
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="admin@gateway.local"
                      className={`pl-9 ${error ? "border-error/50 focus-visible:ring-error/30" : ""}`}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] text-muted-foreground transition-colors hover:text-info animated-underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPw ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Your password"
                      className={`pl-9 pr-9 ${error ? "border-error/50 focus-visible:ring-error/30" : ""}`}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={showPw ? "Hide password" : "Show password"}
                    >
                      {showPw ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox
                    id="remember"
                    checked={remember}
                    onCheckedChange={(v) => setRemember(v === true)}
                    className="size-3.5"
                  />
                  <Label
                    htmlFor="remember"
                    className="cursor-pointer text-xs text-muted-foreground"
                  >
                    Remember my email on this device
                  </Label>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-xs text-error"
                  >
                    {error}
                  </motion.div>
                )}

                {devCode && (
                  <div className="rounded-md border border-warning/40 bg-warning/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-warning">
                      Sandbox dev code
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Telegram couldn&apos;t deliver. Use this 6-digit code on the
                      next screen:
                    </p>
                    <p className="mt-2 text-center text-3xl font-bold tracking-[0.4em] text-foreground text-mono">
                      {devCode}
                    </p>
                  </div>
                )}

                <Button
                  type="submit"
                  className="glow-on-hover w-full active:scale-[0.98]"
                  disabled={submitting || !email || !password}
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Lock className="size-4" />
                  )}
                  Continue
                </Button>
              </motion.div>
            </AnimatePresence>
          </motion.form>

          {/* Demo credentials collapsible */}
          <Collapsible open={showDemo} onOpenChange={setShowDemo}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
              >
                <Info className="size-3" />
                Demo credentials
                <ChevronDown
                  className={`size-3 transition-transform ${showDemo ? "rotate-180" : ""}`}
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 rounded-md border border-border bg-card/60 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-muted-foreground">Email</p>
                    <p className="truncate text-mono text-foreground">
                      admin@gateway.local
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-muted-foreground">Password</p>
                    <p className="truncate text-mono text-foreground">
                      Admin@2026
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fillDemoCreds}
                    className="shrink-0 text-[10px]"
                  >
                    Fill
                  </Button>
                </div>
              </motion.div>
            </CollapsibleContent>
          </Collapsible>

          <p className="mt-4 text-center text-[11px] text-muted-foreground">
            Account locks after 5 failed attempts.
          </p>

          {/* Navigation links: back to landing + supreme admin access */}
          <div className="mt-3 flex items-center justify-center gap-3 text-[11px] text-muted-foreground">
            <button
              type="button"
              onClick={() => setView("landing")}
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              ← Back to home
            </button>
            <span className="text-border">·</span>
            <button
              type="button"
              onClick={() => setView("supreme-login")}
              className="inline-flex items-center gap-1 text-error/70 transition-colors hover:text-error"
            >
              ⚡ Supreme Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
