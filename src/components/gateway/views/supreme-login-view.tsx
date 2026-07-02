"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogicPayWordmark } from "../logo";
import { useAppStore } from "@/lib/stores/app-store";

/**
 * SupremeLoginView — platform-operator login (separate from tenant login).
 *
 * Distinct visual treatment from the tenant login:
 *  - Red accent (`#DC2626`) on the title underline + submit button gradient.
 *  - "Supreme Control Access" heading.
 *  - Calls POST /api/supreme/login → on success transitions to verify-2fa.
 */
export function SupremeLoginView() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const setView = useAppStore((s) => s.setView);
  const setPendingDevCode = useAppStore((s) => s.setPendingDevCode);
  const setPending2faEmail = useAppStore((s) => s.setPending2faEmail);
  const setAuthMode = useAppStore((s) => s.setAuthMode);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/supreme/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Supreme login failed.");
        setShake((s) => s + 1);
        return;
      }
      // Always treat as pending 2FA — the supreme flow requires OTP.
      if (json.devCode) {
        setPendingDevCode(json.devCode);
        toast.warning(
          "Telegram couldn't deliver — your dev code is on the next screen.",
        );
      } else {
        setPendingDevCode(null);
        toast.success("2FA code sent to your Telegram.");
      }
      setPending2faEmail(json.email || username);
      setAuthMode("supreme");
      setView("supreme-verify-2fa");
    } catch (e: any) {
      setError(e?.message || "Network error.");
      setShake((s) => s + 1);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoCreds() {
    setUsername("logicpay_root");
    setPassword("LogicPayRoot@2026");
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background">
      {/* Background grid + subtle red radial glow */}
      <div className="data-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#DC2626]/8 blur-3xl"
      />

      <div className="relative flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-[420px]">
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <LogicPayWordmark className="mb-4" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Supreme Control Access
            </h1>
            {/* Red underline accent */}
            <div
              aria-hidden
              className="mt-2 h-0.5 w-16 rounded-full"
              style={{
                background: "linear-gradient(90deg, #DC2626, #7F1D1D)",
              }}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Platform operator credentials. Two-factor verification required.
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
                  <Label htmlFor="supreme-username">Username</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="supreme-username"
                      type="text"
                      autoComplete="username"
                      placeholder="logicpay_root"
                      className={`pl-9 ${error ? "border-[#DC2626]/50 focus-visible:ring-[#DC2626]/30" : ""}`}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="supreme-password">Password</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="supreme-password"
                      type={showPw ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Your supreme password"
                      className={`pl-9 pr-9 ${error ? "border-[#DC2626]/50 focus-visible:ring-[#DC2626]/30" : ""}`}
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

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-md border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-xs text-[#DC2626]"
                  >
                    {error}
                  </motion.div>
                )}

                <Button
                  type="submit"
                  disabled={submitting || !username || !password}
                  className="w-full active:scale-[0.98] text-white"
                  style={{
                    background:
                      "linear-gradient(135deg, #DC2626, #7F1D1D)",
                  }}
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldAlert className="size-4" />
                  )}
                  Access Supreme Panel →
                </Button>
              </motion.div>
            </AnimatePresence>
          </motion.form>

          {/* Warning footer */}
          <div className="mt-4 rounded-md border border-[#DC2626]/30 bg-[#DC2626]/8 px-4 py-3 text-center text-xs text-[#DC2626]">
            ⚠ This area is monitored. Unauthorized access attempts are logged
            and reported.
          </div>

          {/* Demo creds + back link */}
          <div className="mt-4 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={fillDemoCreds}
              className="text-muted-foreground transition-colors hover:text-foreground animated-underline"
            >
              Demo credentials
            </button>
            <button
              type="button"
              onClick={() => setView("landing")}
              className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3" />
              Back to home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
