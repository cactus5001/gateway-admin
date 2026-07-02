"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Monitor,
  Save,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAppStore } from "@/lib/stores/app-store";
import { formatCountdown, formatDateTime, timeAgo } from "@/lib/format";

interface AdminProfile {
  id: string;
  fullName: string;
  email: string;
  telegramBotToken: string;
  telegramUserId: string;
  telegramConfigured: boolean;
  setupCompletedAt: string;
  lastLoginAt: string | null;
  isLocked: boolean;
  failedLoginCount: number;
}

interface SessionRow {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  attemptCount: number;
  isCurrent: boolean;
}

interface TwoFaStats {
  totalIssued: number;
  totalConsumed: number;
  totalExpired: number;
  last7Days: number;
  healthPct: number;
}

interface LoginHistoryPoint {
  date: string;
  success: number;
  failure: number;
}

interface SecurityScore {
  score: number;
  checks: {
    passwordSet: boolean;
    telegram2fa: boolean;
    noLeakedSessions: boolean;
    failedLoginsOk: boolean;
    notLocked: boolean;
  };
}

export function SettingsView() {
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [showPw, setShowPw] = useState(false);

  // form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [tgBotToken, setTgBotToken] = useState("");
  const [tgUserId, setTgUserId] = useState("");
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");

  // Security Center state
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [twoFaStats, setTwoFaStats] = useState<TwoFaStats | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryPoint[]>([]);
  const [loginHistoryLoading, setLoginHistoryLoading] = useState(true);
  const [now, setNow] = useState(Date.now());

  const setAdmin = useAppStore((s) => s.setAdmin);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/profile", { cache: "no-store" });
        const json = await res.json();
        if (json.admin) {
          setProfile(json.admin);
          setFullName(json.admin.fullName);
          setEmail(json.admin.email);
          setTgBotToken(json.admin.telegramBotToken);
          setTgUserId(json.admin.telegramUserId);
        }
      } catch {
        toast.error("Failed to load profile.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Tick every second so session "expires in mm:ss" countdowns stay live.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await fetch("/api/admin/sessions", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setSessions(Array.isArray(json.sessions) ? json.sessions : []);
    } catch {
      // swallow — the card has its own empty state
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const load2faStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/2fa/stats", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setTwoFaStats(json);
    } catch {
      // swallow
    }
  }, []);

  const loadLoginHistory = useCallback(async () => {
    setLoginHistoryLoading(true);
    try {
      const res = await fetch("/api/admin/login-history?days=14", {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok) setLoginHistory(Array.isArray(json.rows) ? json.rows : []);
    } catch {
      // swallow
    } finally {
      setLoginHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
    load2faStats();
    loadLoginHistory();
  }, [loadSessions, load2faStats, loadLoginHistory]);

  async function revokeSession(id: string) {
    setRevokingId(id);
    try {
      const res = await fetch(
        `/api/admin/sessions/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        toast.success("Session revoked.");
        setSessions((s) => s.filter((r) => r.id !== id));
      } else {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Revoke failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setRevokingId(null);
    }
  }

  async function revokeAllSessions() {
    setRevokingAll(true);
    try {
      const res = await fetch("/api/admin/sessions", { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(
          `Revoked ${json.revokedCount ?? 0} session${(json.revokedCount ?? 0) === 1 ? "" : "s"}.`,
        );
        await loadSessions();
      } else {
        toast.error(json.error || "Revoke failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setRevokingAll(false);
    }
  }

  async function saveProfile() {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          telegramBotToken: tgBotToken,
          telegramUserId: tgUserId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Update failed.");
        return;
      }
      toast.success("Profile updated.");
      // keep the topbar admin name in sync
      const adminState = useAppStore.getState().admin;
      if (adminState) {
        setAdmin({
          id: adminState.id,
          name: json.admin.fullName,
          email: json.admin.email,
        });
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword() {
    if (newPw.length < 10) {
      toast.error("New password must be at least 10 characters.");
      return;
    }
    setSavingPw(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Password change failed.");
        return;
      }
      toast.success("Password changed.");
      setCurPw("");
      setNewPw("");
    } catch {
      toast.error("Network error.");
    } finally {
      setSavingPw(false);
    }
  }

  async function testTelegram() {
    if (!tgBotToken || !tgUserId) {
      toast.error("Enter bot token and user ID first.");
      return;
    }
    setTestingTg(true);
    try {
      const res = await fetch("/api/auth/telegram-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: tgBotToken, userId: tgUserId }),
      });
      const json = await res.json();
      if (json.ok) toast.success("Telegram test message sent.");
      else toast.error(json.error || "Telegram test failed.");
    } catch {
      toast.error("Network error.");
    } finally {
      setTestingTg(false);
    }
  }

  // Real-time password strength score (0..4)
  const pwScore = useMemo(() => {
    let s = 0;
    if (newPw.length >= 8) s += 1;
    if (/[A-Z]/.test(newPw)) s += 1;
    if (/[0-9]/.test(newPw)) s += 1;
    if (/[^A-Za-z0-9]/.test(newPw)) s += 1;
    return s;
  }, [newPw]);

  const pwChecks = useMemo(
    () => ({
      length: newPw.length >= 8,
      upper: /[A-Z]/.test(newPw),
      lower: /[a-z]/.test(newPw),
      digit: /[0-9]/.test(newPw),
      special: /[^A-Za-z0-9]/.test(newPw),
    }),
    [newPw],
  );

  // Composite security score (0..100) — see SecurityScoreCard for breakdown.
  const securityScore: SecurityScore = useMemo(() => {
    const passwordSet = true; // always true after setup wizard
    const telegram2fa = !!(tgBotToken && tgUserId);
    const leaked = sessions.some((s) => {
      const created = new Date(s.createdAt).getTime();
      return Date.now() - created > 24 * 60 * 60 * 1000;
    });
    const noLeakedSessions = !leaked;
    const failedLoginsOk = (profile?.failedLoginCount ?? 0) < 5;
    const notLocked = !profile?.isLocked;
    const score =
      (passwordSet ? 20 : 0) +
      (telegram2fa ? 30 : 0) +
      (noLeakedSessions ? 20 : 0) +
      (failedLoginsOk ? 15 : 0) +
      (notLocked ? 15 : 0);
    return {
      score,
      checks: {
        passwordSet,
        telegram2fa,
        noLeakedSessions,
        failedLoginsOk,
        notLocked,
      },
    };
  }, [tgBotToken, tgUserId, sessions, profile]);

  if (loading || !profile) {
    return (
      <div className="space-y-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-48 rounded-lg border border-border bg-card animate-shimmer"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Settings</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your admin profile, security credentials, and Telegram 2FA configuration.
        </p>
      </div>

      {/* === Security Health Score (TOP of Security Center) === */}
      <SecurityScoreCard score={securityScore} />

      {/* Profile section */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-lg border border-border bg-card p-6 shadow-inner-glow border-l-[3px] border-l-info"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
            <User className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Admin profile</h3>
            <p className="text-xs text-muted-foreground">
              Your identity and contact details.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fullName" className="text-xs">Full name</Label>
            <Input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="bg-background"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email" className="text-xs">Email address</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-background"
            />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-border bg-secondary/40 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Account status
            </p>
            <div className="mt-1 flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  profile.isLocked
                    ? "border-error/40 text-error"
                    : "border-success/40 text-success"
                }
              >
                {profile.isLocked ? "Locked" : "Active"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {profile.failedLoginCount > 0
                  ? `${profile.failedLoginCount} failed login${profile.failedLoginCount === 1 ? "" : "s"}`
                  : "No failed logins"}
              </span>
            </div>
          </div>
          <div className="text-right text-[10px] text-muted-foreground">
            <div>Setup: {new Date(profile.setupCompletedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</div>
            {profile.lastLoginAt && (
              <div>Last login: {new Date(profile.lastLoginAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</div>
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <Button onClick={saveProfile} disabled={savingProfile}>
            {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save profile
          </Button>
        </div>
      </motion.section>

      {/* Telegram 2FA section */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.05 }}
        className="rounded-lg border border-border bg-card p-6 shadow-inner-glow border-l-[3px] border-l-success"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
              <Send className="size-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Telegram 2FA</h3>
              <p className="text-xs text-muted-foreground">
                Bot token + chat ID for delivering login verification codes.
              </p>
            </div>
          </div>
          {profile.telegramConfigured && (
            <Badge variant="outline" className="border-success/40 text-success">
              <Check className="mr-1 size-3" />
              Configured
            </Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="tgBot" className="text-xs">Bot token</Label>
            <Input
              id="tgBot"
              value={tgBotToken}
              onChange={(e) => setTgBotToken(e.target.value)}
              placeholder="123456:ABC-..."
              className="bg-background text-mono text-xs"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tgUid" className="text-xs">User ID</Label>
            <Input
              id="tgUid"
              value={tgUserId}
              onChange={(e) => setTgUserId(e.target.value)}
              placeholder="123456789"
              className="bg-background text-mono text-xs"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <Button variant="outline" onClick={testTelegram} disabled={testingTg}>
            {testingTg ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Send test message
          </Button>
          <Button onClick={saveProfile} disabled={savingProfile}>
            {savingProfile ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Save Telegram config
          </Button>
        </div>
      </motion.section>

      {/* Change password section — enhanced with strength meter + requirements */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.1 }}
        className="rounded-lg border border-border bg-card p-6 shadow-inner-glow border-l-[3px] border-l-warning"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-foreground">
            <KeyRound className="size-4" />
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Change password</h3>
              <p className="text-xs text-muted-foreground">
                Use at least 10 characters. Hashed with bcrypt (cost 12).
              </p>
            </div>
            {profile.lastLoginAt && (
              <span className="shrink-0 text-[10px] text-muted-foreground">
                Last changed {timeAgo(profile.lastLoginAt)}
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="curPw" className="text-xs">Current password</Label>
            <div className="relative">
              <Input
                id="curPw"
                type={showPw ? "text" : "password"}
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="bg-background pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="newPw" className="text-xs">New password</Label>
            <Input
              id="newPw"
              type={showPw ? "text" : "password"}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="bg-background"
            />
            {newPw.length > 0 && newPw.length < 10 && (
              <p className="text-[10px] text-warning">Minimum 10 characters.</p>
            )}

            {/* Password strength meter — live as the user types */}
            {newPw.length > 0 && (
              <PasswordStrengthMeter score={pwScore} />
            )}
          </div>
        </div>

        {/* Password requirements — visible whenever the user has started typing */}
        {newPw.length > 0 && (
          <PasswordRequirements checks={pwChecks} />
        )}

        <div className="mt-5 flex justify-end">
          <Button
            onClick={changePassword}
            disabled={savingPw || !curPw || newPw.length < 10}
          >
            {savingPw ? <Loader2 className="size-4 animate-spin" /> : <Shield className="size-4" />}
            Update password
          </Button>
        </div>
      </motion.section>

      {/* === 2FA Statistics card === */}
      <TwoFaStatsCard stats={twoFaStats} />

      {/* === Active Sessions card === */}
      <ActiveSessionsCard
        sessions={sessions}
        loading={sessionsLoading}
        revokingId={revokingId}
        revokingAll={revokingAll}
        now={now}
        onRevoke={revokeSession}
        onRevokeAll={revokeAllSessions}
      />

      {/* === Login activity (last 14 days) chart === */}
      <LoginHistoryChart rows={loginHistory} loading={loginHistoryLoading} />

      {/* Security overview */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.15 }}
        className="rounded-lg border border-border bg-card p-6 shadow-inner-glow border-l-[3px] border-l-error"
      >
        <div className="mb-5 flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
            <Shield className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Security overview</h3>
            <p className="text-xs text-muted-foreground">
              Snapshot of your account security posture.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SecurityCard
            icon={<Lock className="size-3.5" />}
            label="Password"
            value="bcrypt cost 12"
            tone="success"
          />
          <SecurityCard
            icon={<Mail className="size-3.5" />}
            label="2FA"
            value={profile.telegramConfigured ? "Telegram enabled" : "Not configured"}
            tone={profile.telegramConfigured ? "success" : "warning"}
          />
          <SecurityCard
            icon={<KeyRound className="size-3.5" />}
            label="Session"
            value="24h HMAC cookie"
            tone="info"
          />
          <SecurityCard
            icon={<AlertTriangle className="size-3.5" />}
            label="Lockout"
            value={profile.isLocked ? "Locked" : "Threshold 5 / 5"}
            tone={profile.isLocked ? "error" : "success"}
          />
        </div>

        <Separator className="my-5" />

        <div className="rounded-md border border-error/30 bg-error/5 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-error" />
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">Account self-unlock</p>
              <p className="mt-1 text-xs text-muted-foreground">
                If your account is locked after 5 failed login attempts, you can self-unlock here. Telegram notification is sent on every lockout.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3 border-error/40 text-error hover:bg-error/10"
                disabled={!profile.isLocked}
                onClick={async () => {
                  try {
                    const r = await fetch("/api/admin/unlock", { method: "POST" });
                    if (r.ok) {
                      toast.success("Account unlocked.");
                      setProfile({ ...profile, isLocked: false, failedLoginCount: 0 });
                    } else toast.error("Unlock failed.");
                  } catch {
                    toast.error("Network error.");
                  }
                }}
              >
                Unlock account
              </Button>
            </div>
          </div>
        </div>
      </motion.section>
    </div>
  );
}

/* ============================================================ */
/* === Security Center — feature sub-components             === */
/* ============================================================ */

/** Conic-gradient circular progress ring with the security score + label. */
function SecurityScoreCard({ score }: { score: SecurityScore }) {
  const { score: value, checks } = score;
  const bucket =
    value >= 85
      ? { label: "Excellent", color: "#22C55E", icon: ShieldCheck }
      : value >= 65
        ? { label: "Good", color: "#EAB308", icon: ShieldCheck }
        : value >= 40
          ? { label: "Needs attention", color: "#F37021", icon: ShieldAlert }
          : { label: "At risk", color: "#EF4444", icon: ShieldAlert };

  const Icon = bucket.icon;
  const ringDeg = Math.round((value / 100) * 360);

  const breakdown = [
    {
      label: "Password set",
      ok: checks.passwordSet,
      points: 20,
      hint: "bcrypt-hashed, configured at setup",
    },
    {
      label: "Telegram 2FA configured",
      ok: checks.telegram2fa,
      points: 30,
      hint: "bot token + user id",
    },
    {
      label: "No leaked 2FA sessions",
      ok: checks.noLeakedSessions,
      points: 20,
      hint: "no unconsumed session older than 24h",
    },
    {
      label: "Failed logins < 5",
      ok: checks.failedLoginsOk,
      points: 15,
      hint: "below auto-lockout threshold",
    },
    {
      label: "Account not locked",
      ok: checks.notLocked,
      points: 15,
      hint: "active, self-unlock available",
    },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-lg border border-border bg-card p-6 shadow-inner-glow"
      style={{
        background: `linear-gradient(135deg, var(--card) 0%, color-mix(in srgb, ${bucket.color} 4%, var(--card)) 100%)`,
      }}
    >
      <div className="mb-5 flex items-center gap-3">
        <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
          <Shield className="size-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">Security health score</h3>
          <p className="text-xs text-muted-foreground">
            Composite score across 5 account-security checks.
          </p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
        {/* Conic-gradient ring */}
        <div className="flex items-center justify-center">
          <div
            className="relative flex size-32 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(${bucket.color} ${ringDeg}deg, var(--secondary) ${ringDeg}deg 360deg)`,
            }}
            role="img"
            aria-label={`Security score ${value} out of 100, ${bucket.label}`}
          >
            <div className="absolute inset-[6px] flex flex-col items-center justify-center rounded-full bg-card">
              <Icon className="size-4" style={{ color: bucket.color }} />
              <span
                className="mt-1 text-2xl font-bold tabular-nums"
                style={{ color: bucket.color }}
              >
                {value}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground">
                / 100
              </span>
            </div>
          </div>
        </div>

        {/* Label + breakdown */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              style={{
                borderColor: `${bucket.color}55`,
                color: bucket.color,
              }}
            >
              <Icon className="mr-1 size-3" />
              {bucket.label}
            </Badge>
            <p className="text-xs text-muted-foreground">
              {value >= 85
                ? "Strong posture — keep it up."
                : value >= 65
                  ? "Solid, with room to harden."
                  : value >= 40
                    ? "Address the failing checks below."
                    : "Immediate action recommended."}
            </p>
          </div>

          <ul className="grid gap-1.5">
            {breakdown.map((b) => (
              <li
                key={b.label}
                className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/40 px-3 py-1.5"
              >
                <div className="flex items-center gap-2">
                  {b.ok ? (
                    <Check className="size-3.5 text-success" />
                  ) : (
                    <X className="size-3.5 text-error" />
                  )}
                  <span className="text-xs font-medium text-foreground">
                    {b.label}
                  </span>
                  <span className="hidden text-[10px] text-muted-foreground sm:inline">
                    · {b.hint}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-semibold tabular-nums ${
                    b.ok ? "text-success" : "text-muted-foreground"
                  }`}
                >
                  +{b.points}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </motion.section>
  );
}

/** 4-segment password strength meter + label. */
function PasswordStrengthMeter({ score }: { score: number }) {
  const cfg =
    score <= 1
      ? { label: "Weak", color: "bg-error", text: "text-error" }
      : score === 2
        ? { label: "Fair", color: "bg-warning", text: "text-warning" }
        : score === 3
          ? { label: "Good", color: "bg-success", text: "text-success" }
          : { label: "Strong", color: "bg-success", text: "text-success" };

  return (
    <div className="mt-2 flex items-center gap-2">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i < score ? cfg.color : "bg-secondary"
            }`}
          />
        ))}
      </div>
      <span className={`text-[10px] font-semibold uppercase tracking-wider ${cfg.text}`}>
        {cfg.label}
      </span>
    </div>
  );
}

/** Password requirements checklist — green Check when met, muted X when not. */
function PasswordRequirements({
  checks,
}: {
  checks: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    digit: boolean;
    special: boolean;
  };
}) {
  const items: { label: string; ok: boolean }[] = [
    { label: "At least 8 characters", ok: checks.length },
    { label: "Mix of upper & lowercase", ok: checks.upper && checks.lower },
    { label: "At least one digit", ok: checks.digit },
    { label: "At least one special character", ok: checks.special },
  ];
  return (
    <div className="mt-4 rounded-md border border-border bg-background/40 px-4 py-3">
      <p className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">
        Password requirements
      </p>
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-2 text-xs">
            {it.ok ? (
              <Check className="size-3.5 shrink-0 text-success" />
            ) : (
              <X className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className={it.ok ? "text-foreground" : "text-muted-foreground"}>
              {it.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 2FA Statistics card — 4 mini-stat boxes + health percentage. */
function TwoFaStatsCard({ stats }: { stats: TwoFaStats | null }) {
  const items = [
    {
      icon: KeyRound,
      label: "Total issued",
      value: stats?.totalIssued ?? 0,
      tone: "info" as const,
    },
    {
      icon: Check,
      label: "Verified",
      value: stats?.totalConsumed ?? 0,
      tone: "success" as const,
    },
    {
      icon: Clock,
      label: "Expired",
      value: stats?.totalExpired ?? 0,
      tone: "error" as const,
    },
    {
      icon: Activity,
      label: "Last 7 days",
      value: stats?.last7Days ?? 0,
      tone: "warning" as const,
    },
  ];

  const healthPct = stats?.healthPct ?? 100;
  const healthTone =
    healthPct >= 80 ? "success" : healthPct >= 50 ? "warning" : "error";
  const healthColor = {
    success: "text-success",
    warning: "text-warning",
    error: "text-error",
  }[healthTone];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-lg border border-border bg-card p-6 shadow-inner-glow"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">2FA statistics</h3>
            <p className="text-xs text-muted-foreground">
              All-time verification code usage and last-7-day activity.
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            2FA health
          </p>
          <p className={`text-lg font-bold tabular-nums ${healthColor}`}>
            {healthPct}%
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <div
            key={it.label}
            className="rounded-md border border-border bg-background/40 px-3 py-2.5"
          >
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
              <it.icon className="size-3.5" />
              {it.label}
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
              {it.value}
            </p>
          </div>
        ))}
      </div>
    </motion.section>
  );
}

/** Active Sessions card — list of unconsumed 2FA sessions with revoke buttons. */
function ActiveSessionsCard({
  sessions,
  loading,
  revokingId,
  revokingAll,
  now,
  onRevoke,
  onRevokeAll,
}: {
  sessions: SessionRow[];
  loading: boolean;
  revokingId: string | null;
  revokingAll: boolean;
  now: number;
  onRevoke: (id: string) => void;
  onRevokeAll: () => void;
}) {
  const otherCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-lg border border-border bg-card p-6 shadow-inner-glow"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
            <Smartphone className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Active sessions</h3>
            <p className="text-xs text-muted-foreground">
              Pending 2FA sessions that haven&apos;t been consumed or expired.
            </p>
          </div>
        </div>
        {sessions.length > 0 && (
          <Badge variant="outline" className="border-info/30 text-info">
            {sessions.length} active
          </Badge>
        )}
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-16 w-full animate-shimmer rounded-md border border-border"
            />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-background/30 px-4 py-8 text-center">
          <ShieldCheck className="mx-auto size-5 text-muted-foreground" />
          <p className="mt-2 text-sm text-foreground">
            No active sessions besides this one.
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            All pending 2FA challenges have been verified or expired.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {sessions.map((s, idx) => (
              <motion.div
                key={s.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, delay: idx * 0.03 }}
                className="flex flex-col gap-3 rounded-md border border-border bg-background/40 p-3 sm:flex-row sm:items-center"
              >
                {/* Device / browser icon */}
                <div className="flex size-8 shrink-0 items-center justify-center rounded bg-secondary text-muted-foreground">
                  {guessDeviceIcon(s.userAgent)}
                </div>

                {/* Session metadata */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-foreground">
                      {s.ipAddress || "unknown IP"}
                    </span>
                    {s.isCurrent && (
                      <Badge
                        variant="outline"
                        className="border-success/40 text-success"
                      >
                        This session
                      </Badge>
                    )}
                    {s.attemptCount > 0 && (
                      <Badge
                        variant="outline"
                        className="border-warning/30 text-warning"
                      >
                        {s.attemptCount} failed attempt{s.attemptCount === 1 ? "" : "s"}
                      </Badge>
                    )}
                  </div>
                  <p
                    className="mt-0.5 truncate text-[10px] text-muted-foreground"
                    title={s.userAgent || ""}
                  >
                    {truncateUA(s.userAgent)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      {timeAgo(s.createdAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Activity className="size-3" />
                      created {formatDateTime(s.createdAt)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 tabular-nums ${
                        getRemainingSeconds(s.expiresAt, now) < 60
                          ? "text-error"
                          : "text-muted-foreground"
                      }`}
                    >
                      <Clock className="size-3" />
                      expires in {formatCountdown(Math.max(0, getRemainingSeconds(s.expiresAt, now)))}
                    </span>
                  </div>
                </div>

                {/* Revoke button */}
                <div className="shrink-0 sm:ml-auto">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-error/30 text-error hover:bg-error/10"
                        disabled={s.isCurrent || revokingId === s.id}
                        onClick={() => onRevoke(s.id)}
                        aria-label={`Revoke session ${s.id.substring(0, 8)}`}
                      >
                        {revokingId === s.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                        Revoke
                      </Button>
                    </TooltipTrigger>
                    {s.isCurrent && (
                      <TooltipContent>
                        Cannot revoke your own active session.
                      </TooltipContent>
                    )}
                  </Tooltip>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
            <p className="text-[10px] text-muted-foreground">
              {otherCount > 0
                ? `${otherCount} other session${otherCount === 1 ? "" : "s"} can be revoked.`
                : "Only your current session is active."}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="border-error/30 text-error hover:bg-error/10"
              disabled={otherCount === 0 || revokingAll}
              onClick={onRevokeAll}
            >
              {revokingAll ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Revoke all other sessions
            </Button>
          </div>
        </div>
      )}
    </motion.section>
  );
}

/** Login activity (last 14 days) — stacked bar chart of success vs failure. */
function LoginHistoryChart({
  rows,
  loading,
}: {
  rows: LoginHistoryPoint[];
  loading: boolean;
}) {
  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        date: r.date.slice(5), // "MM-DD" axis label
        success: r.success,
        failure: r.failure,
      })),
    [rows],
  );

  const totalSuccess = rows.reduce((a, r) => a + r.success, 0);
  const totalFailure = rows.reduce((a, r) => a + r.failure, 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-lg border border-border bg-card p-6 shadow-inner-glow"
    >
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-foreground">
            <Activity className="size-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Login activity (last 14 days)
            </h3>
            <p className="text-xs text-muted-foreground">
              Daily successful verifications vs. failed/locked attempts.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-success" />
            <span className="text-muted-foreground">Success</span>
            <span className="font-medium text-foreground tabular-nums">
              {totalSuccess}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-error" />
            <span className="text-muted-foreground">Failure</span>
            <span className="font-medium text-foreground tabular-nums">
              {totalFailure}
            </span>
          </span>
        </div>
      </div>

      {loading && chartData.length === 0 ? (
        <div className="h-[120px] w-full animate-shimmer rounded" />
      ) : chartData.length === 0 ? (
        <div className="flex h-[120px] items-center justify-center text-xs text-muted-foreground">
          No login activity in the last 14 days.
        </div>
      ) : (
        <div className="h-[120px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 4, bottom: 0, left: -24 }}
              barCategoryGap="18%"
            >
              <CartesianGrid
                stroke="#222222"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                stroke="#404040"
                tick={{
                  fill: "#888888",
                  fontSize: 10,
                  fontFamily: "var(--font-geist-mono)",
                }}
                tickLine={false}
                axisLine={{ stroke: "#222222" }}
                interval="preserveStartEnd"
              />
              <YAxis
                stroke="#404040"
                tick={{
                  fill: "#888888",
                  fontSize: 10,
                  fontFamily: "var(--font-geist-mono)",
                }}
                tickLine={false}
                axisLine={{ stroke: "#222222" }}
                allowDecimals={false}
                width={28}
              />
              <RechartsTooltip
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                contentStyle={{
                  backgroundColor: "#1A1A1A",
                  border: "1px solid #222222",
                  borderRadius: "8px",
                  color: "#F5F5F5",
                  fontSize: "12px",
                  fontFamily: "var(--font-geist-mono)",
                }}
                labelStyle={{ color: "#888888" }}
                itemStyle={{ color: "#F5F5F5" }}
              />
              <Bar
                dataKey="success"
                stackId="a"
                fill="#22C55E"
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="failure"
                stackId="a"
                fill="#EF4444"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </motion.section>
  );
}

/* ============================================================ */
/* === Existing SecurityCard (unchanged)                    === */
/* ============================================================ */

function SecurityCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "success" | "warning" | "error" | "info";
}) {
  const toneClass = {
    success: "border-success/30 text-success",
    warning: "border-warning/30 text-warning",
    error: "border-error/30 text-error",
    info: "border-info/30 text-info",
  }[tone];
  return (
    <div className={`rounded-md border ${toneClass} bg-background/40 px-3 py-2.5`}>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider opacity-80">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-xs font-medium text-foreground">{value}</p>
    </div>
  );
}

/* ============================================================ */
/* === Helpers                                               === */
/* ============================================================ */

function getRemainingSeconds(expiresAt: string, now: number): number {
  return Math.floor((new Date(expiresAt).getTime() - now) / 1000);
}

function truncateUA(ua: string | null): string {
  if (!ua) return "unknown user agent";
  if (ua.length <= 80) return ua;
  return `${ua.slice(0, 77)}...`;
}

function guessDeviceIcon(ua: string | null) {
  if (!ua) return <Globe className="size-4" />;
  const lower = ua.toLowerCase();
  if (
    lower.includes("mobile") ||
    lower.includes("android") ||
    lower.includes("iphone")
  ) {
    return <Smartphone className="size-4" />;
  }
  if (lower.includes("bot") || lower.includes("curl") || lower.includes("http")) {
    return <Globe className="size-4" />;
  }
  return <Monitor className="size-4" />;
}
