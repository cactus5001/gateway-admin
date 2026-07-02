"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { LogicPayWordmark } from "../logo";
import { useAppStore } from "@/lib/stores/app-store";
import { formatCountdown } from "@/lib/format";

const COUNTDOWN_SECONDS = 5 * 60;

/**
 * SupremeVerify2faView — mirrors the tenant verify-2fa view but calls
 * POST /api/supreme/verify-2fa with `{ username, code }`. On success,
 * stores the supreme admin in the Zustand store and routes to the
 * supreme overview.
 */
export function SupremeVerify2faView() {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(COUNTDOWN_SECONDS);

  const pending2faEmail = useAppStore((s) => s.pending2faEmail);
  const pendingDevCode = useAppStore((s) => s.pendingDevCode);
  const setView = useAppStore((s) => s.setView);
  const setSupremeAdmin = useAppStore((s) => s.setSupremeAdmin);
  const setAuthMode = useAppStore((s) => s.setAuthMode);

  // 5-minute countdown
  useEffect(() => {
    if (remaining <= 0) return;
    const id = setTimeout(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearTimeout(id);
  }, [remaining]);

  async function submit() {
    if (code.length !== 6) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/supreme/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: pending2faEmail,
          code,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Verification failed.");
        setCode("");
        return;
      }
      toast.success("Supreme access granted.");
      setSupremeAdmin(json.admin);
      setAuthMode("supreme");
      setView("supreme-overview");
    } catch (e: any) {
      setError(e?.message || "Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resend() {
    if (!pending2faEmail) {
      setView("supreme-login");
      return;
    }
    try {
      const res = await fetch("/api/supreme/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: pending2faEmail, password: "" }),
      });
      const json = await res.json();
      if (json.devCode) {
        toast.warning("New dev code generated. Check the panel below.", {
          description: `Code: ${json.devCode}`,
        });
        useAppStore.getState().setPendingDevCode(json.devCode);
        setRemaining(COUNTDOWN_SECONDS);
        setCode("");
      } else if (res.ok) {
        toast.success("New 2FA code sent to your Telegram.");
        setRemaining(COUNTDOWN_SECONDS);
        setCode("");
      } else {
        toast.error("Could not resend — please log in again.");
        setView("supreme-login");
      }
    } catch {
      toast.error("Network error.");
    }
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background bg-grid">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/3 size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#DC2626]/8 blur-3xl"
      />
      <div className="relative flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-6 flex flex-col items-center text-center"
          >
            <LogicPayWordmark className="mb-4" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Supreme two-factor
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Enter the 6-digit code from Telegram
              {pending2faEmail ? (
                <>
                  {" "}
                  sent to{" "}
                  <span className="text-mono text-xs text-foreground">
                    {pending2faEmail}
                  </span>
                </>
              ) : null}
              .
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            className="rounded-lg border border-border bg-card p-6 shadow-inner-glow backdrop-blur-xl"
          >
            <div className="flex flex-col items-center gap-5">
              <div
                className="flex size-12 items-center justify-center rounded-full border border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626]"
                aria-hidden
              >
                <ShieldCheck className="size-5" />
              </div>

              <InputOTP
                maxLength={6}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setError(null);
                }}
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} className="size-12 text-lg" />
                  <InputOTPSlot index={1} className="size-12 text-lg" />
                  <InputOTPSlot index={2} className="size-12 text-lg" />
                  <InputOTPSlot index={3} className="size-12 text-lg" />
                  <InputOTPSlot index={4} className="size-12 text-lg" />
                  <InputOTPSlot index={5} className="size-12 text-lg" />
                </InputOTPGroup>
              </InputOTP>

              {error && (
                <div className="w-full rounded-md border border-[#DC2626]/40 bg-[#DC2626]/10 px-3 py-2 text-center text-xs text-[#DC2626]">
                  {error}
                </div>
              )}

              {pendingDevCode && (
                <div className="w-full rounded-md border border-warning/40 bg-warning/10 px-3 py-2.5 text-center">
                  <div className="text-[10px] uppercase tracking-wider text-warning">
                    Sandbox — Telegram couldn&apos;t deliver
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Your dev verification code:
                  </div>
                  <div className="text-mono mt-1 text-2xl font-semibold tracking-[0.3em] text-foreground">
                    {pendingDevCode}
                  </div>
                </div>
              )}

              <div className="flex w-full items-center justify-between text-xs text-muted-foreground">
                <span>
                  Code expires in{" "}
                  <span
                    className={`text-mono ${remaining < 60 ? "text-[#DC2626]" : "text-foreground"}`}
                  >
                    {formatCountdown(remaining)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={resend}
                  disabled={remaining > 0}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
                >
                  <RefreshCw className="size-3" />
                  Resend code
                </button>
              </div>

              <Button
                className="w-full active:scale-[0.98] text-white"
                disabled={code.length !== 6 || submitting}
                onClick={submit}
                style={{
                  background: "linear-gradient(135deg, #DC2626, #7F1D1D)",
                }}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                Verify &amp; enter supreme panel
              </Button>

              <button
                type="button"
                onClick={() => setView("supreme-login")}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-3" />
                Back to supreme login
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
