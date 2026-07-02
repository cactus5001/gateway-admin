"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlarmClock,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Hash,
  KeyRound,
  Link2,
  LinkIcon,
  Loader2,
  Receipt,
  RefreshCw,
  Smartphone,
  Timer,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlatformPill } from "./primitives";
import { formatBDT, formatDateTime, timeAgo } from "@/lib/format";

type IntentStatus = "PENDING" | "VERIFIED" | "EXPIRED" | "CANCELLED";

interface MerchantApiKeyInfo {
  id: string;
  label: string;
  keyPreview: string;
  webhookUrl: string | null;
}

interface IntentDetail {
  id: string;
  merchantRef: string | null;
  platform: "bKash" | "Nagad";
  grossAmount: number;
  cashoutCharge: number;
  netAmount: number;
  status: IntentStatus;
  instructions: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  merchantApiKey: MerchantApiKeyInfo | null;
}

interface MatchedTxn {
  id: string;
  transactionId: string;
  platform: "bKash" | "Nagad";
  transactionType: string;
  senderNumber: string;
  grossAmount: number;
  cashoutCharge: number;
  netAmount: number;
  status: string;
  captureMethod: string;
  createdAt: string;
  webhookDelivered: boolean;
  webhookAttempts: number;
  webhookResponseCode: number | null;
  device: { id: string; deviceName: string } | null;
}

interface AuditEntry {
  id: string;
  category: string;
  action: string;
  severity: string;
  message: string;
  detail: string | null;
  createdAt: string;
}

interface DetailResponse {
  intent: IntentDetail;
  matchedTransactions: MatchedTxn[];
  auditEvents: AuditEntry[];
  meta: {
    isExpired: boolean;
    isExpiringSoon: boolean;
    secondsToExpiry: number;
    matchedCount: number;
    hasMatch: boolean;
  };
}

interface PaymentIntentDetailSheetProps {
  intentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIntentUpdated?: () => void;
}

export function PaymentIntentDetailSheet({
  intentId,
  open,
  onOpenChange,
  onIntentUpdated,
}: PaymentIntentDetailSheetProps) {
  const [data, setData] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  // Tick every second for the countdown
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open]);

  const load = useCallback(async () => {
    if (!intentId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/payment-intents/${intentId}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error(j.error || "Failed to load intent.");
        return;
      }
      const json: DetailResponse = await res.json();
      setData(json);
    } catch {
      toast.error("Network error.");
    } finally {
      setLoading(false);
    }
  }, [intentId]);

  useEffect(() => {
    if (open && intentId) load();
    if (!open) {
      setData(null);
      setActing(false);
    }
  }, [open, intentId, load]);

  const runAction = useCallback(
    async (action: "verify" | "cancel" | "extend") => {
      if (!intentId) return;
      setActing(true);
      try {
        const res = await fetch(`/api/payment-intents/${intentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Action failed.");
          return;
        }
        toast.success(
          action === "verify"
            ? "Intent verified."
            : action === "cancel"
              ? "Intent cancelled."
              : "Expiry extended by 30 minutes.",
        );
        await load();
        onIntentUpdated?.();
      } catch {
        toast.error("Network error.");
      } finally {
        setActing(false);
      }
    },
    [intentId, load, onIntentUpdated],
  );

  const copyDeepLink = useCallback(() => {
    if (!intentId) return;
    const url = `${window.location.origin}${window.location.pathname}#intent/${intentId}`;
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true);
        toast.success("Deep link copied to clipboard.");
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => toast.error("Copy failed."));
  }, [intentId]);

  const copyInstructions = useCallback(() => {
    if (!data) return;
    navigator.clipboard
      .writeText(data.intent.instructions)
      .then(() => toast.success("Instructions copied."))
      .catch(() => toast.error("Copy failed."));
  }, [data]);

  const intent = data?.intent;
  const meta = data?.meta;

  const expiryMs = intent ? new Date(intent.expiresAt).getTime() : 0;
  const secondsLeft = Math.max(0, Math.floor((expiryMs - now) / 1000));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const isPending = intent?.status === "PENDING";
  const isExpiringSoon =
    isPending && secondsLeft > 0 && secondsLeft < 5 * 60;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-xl md:max-w-2xl"
      >
        {/* Header */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          {intent ? (
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <PlatformPill platform={intent.platform} />
                  <IntentStatusBadge status={intent.status} />
                  {intent.merchantRef && (
                    <Badge variant="outline" className="rounded font-mono text-[10px]">
                      <Hash className="mr-1 size-2.5" />
                      {intent.merchantRef}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <SheetTitle className="text-mono text-base font-semibold text-foreground">
                    {intent.id.slice(-12).toUpperCase()}
                  </SheetTitle>
                  <button
                    onClick={copyDeepLink}
                    className={`rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${copied ? "text-success" : ""}`}
                    aria-label="Copy deep link"
                    title="Copy deep link"
                  >
                    <Link2 className="size-3.5" />
                  </button>
                </div>
                <SheetDescription className="flex items-center gap-1.5 text-xs">
                  <Clock className="size-3" />
                  {formatDateTime(intent.createdAt)}
                  <span className="text-muted-foreground/60">·</span>
                  <span className="text-muted-foreground">
                    {timeAgo(intent.createdAt)}
                  </span>
                </SheetDescription>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Net amount
                </p>
                <p className="text-mono text-2xl font-bold text-foreground">
                  {formatBDT(intent.netAmount)}
                </p>
                <div className="mt-0.5 flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
                  <span>Gross {formatBDT(intent.grossAmount)}</span>
                  {intent.cashoutCharge > 0 && (
                    <>
                      <span className="text-muted-foreground/60">·</span>
                      <span>Fee {formatBDT(intent.cashoutCharge)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-16 animate-shimmer rounded" />
          )}
        </SheetHeader>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto scrollbar-thin px-6 py-5">
          {loading && !intent ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 w-full animate-shimmer rounded-md bg-secondary/40"
                />
              ))}
            </div>
          ) : !intent || !meta ? null : (
            <>
              {/* Expiry countdown */}
              {isPending && (
                <section>
                  <div
                    className={`flex items-center justify-between rounded-md border px-4 py-3 ${
                      secondsLeft === 0
                        ? "border-error/40 bg-error/10"
                        : isExpiringSoon
                          ? "border-warning/40 bg-warning/10"
                          : "border-info/30 bg-info/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Timer
                        className={`size-4 ${
                          secondsLeft === 0
                            ? "text-error"
                            : isExpiringSoon
                              ? "text-warning"
                              : "text-info"
                        }`}
                      />
                      <div>
                        <p className="text-xs font-semibold text-foreground">
                          {secondsLeft === 0
                            ? "Expired — awaiting cleanup"
                            : "Time remaining"}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          Auto-expires at {formatDateTime(intent.expiresAt)}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`text-mono text-lg font-bold tabular-nums ${
                        secondsLeft === 0
                          ? "text-error"
                          : isExpiringSoon
                            ? "text-warning"
                            : "text-foreground"
                      }`}
                    >
                      {mm}:{ss}
                    </div>
                  </div>
                </section>
              )}

              {/* Merchant / API key info */}
              <section>
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <KeyRound className="size-3" />
                  Merchant context
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <DetailField
                    icon={<KeyRound className="size-3.5" />}
                    label="API Key"
                    value={
                      intent.merchantApiKey
                        ? intent.merchantApiKey.label
                        : "Unassigned"
                    }
                    sub={
                      intent.merchantApiKey
                        ? `pgw_live_…${intent.merchantApiKey.keyPreview}`
                        : undefined
                    }
                  />
                  <DetailField
                    icon={<Webhook className="size-3.5" />}
                    label="Webhook URL"
                    value={
                      intent.merchantApiKey?.webhookUrl || "Not configured"
                    }
                    mono
                  />
                  <DetailField
                    icon={<Receipt className="size-3.5" />}
                    label="Created"
                    value={formatDateTime(intent.createdAt)}
                  />
                  <DetailField
                    icon={<AlarmClock className="size-3.5" />}
                    label="Expires"
                    value={formatDateTime(intent.expiresAt)}
                  />
                </div>
              </section>

              {/* Payment instructions (USSD / QR-like) */}
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <CreditCard className="size-3" />
                  Payment instructions
                </h3>
                <div className="group relative">
                  <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-secondary/30 p-3 text-mono text-xs leading-relaxed text-foreground scrollbar-thin">
                    {intent.instructions}
                  </pre>
                  <button
                    onClick={copyInstructions}
                    className="absolute right-2 top-2 rounded border border-border bg-card/80 p-1.5 text-muted-foreground opacity-0 backdrop-blur transition-opacity hover:text-foreground group-hover:opacity-100"
                    aria-label="Copy instructions"
                  >
                    <Copy className="size-3" />
                  </button>
                </div>
              </section>

              {/* Matched transactions */}
              <section>
                <h3 className="mb-2 flex items-center justify-between gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <LinkIcon className="size-3" />
                    Matched transactions
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      meta.hasMatch
                        ? "border-success/40 bg-success/10 text-success"
                        : "border-muted-foreground/30 bg-muted/10 text-muted-foreground"
                    }
                  >
                    {meta.matchedCount} match{meta.matchedCount === 1 ? "" : "es"}
                  </Badge>
                </h3>
                {data.matchedTransactions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-center">
                    <Smartphone className="size-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">
                      No captured transaction matches this intent yet.
                    </p>
                    <p className="text-[10px] text-muted-foreground/70">
                      Matching by platform + net amount + 1h window
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {data.matchedTransactions.map((t, i) => (
                      <motion.div
                        key={t.id}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: i * 0.04 }}
                        className="flex items-center gap-3 rounded-md border border-border bg-secondary/20 px-3 py-2"
                      >
                        <PlatformPill platform={t.platform} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-mono text-xs text-foreground">
                            {t.transactionId}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {t.captureMethod} · {t.transactionType.replace("_", " ")} · {timeAgo(t.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-mono text-xs font-semibold text-foreground">
                            {formatBDT(t.netAmount)}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {t.senderNumber}
                          </p>
                        </div>
                        <TxnStatusPill status={t.status} />
                      </motion.div>
                    ))}
                  </div>
                )}
              </section>

              {/* Audit timeline */}
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Activity className="size-3" />
                  Audit log ({data.auditEvents.length})
                </h3>
                <div className="max-h-56 space-y-1.5 overflow-y-auto scrollbar-thin">
                  {data.auditEvents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-center">
                      <Activity className="size-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">
                        No audit events for this intent yet.
                      </p>
                    </div>
                  ) : (
                    data.auditEvents.map((e, i) => (
                      <motion.div
                        key={e.id}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: i * 0.03 }}
                        className="rounded-md border border-border bg-secondary/20 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {e.action}
                          </span>
                          <span
                            className="shrink-0 text-mono text-[10px] text-muted-foreground"
                            title={formatDateTime(e.createdAt)}
                          >
                            {timeAgo(e.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {e.message}
                        </p>
                      </motion.div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer actions */}
        {intent && (
          <div className="border-t border-border bg-card px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                Actions
              </span>
              {isPending && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => runAction("extend")}
                    disabled={acting}
                    className="border-info/30 text-info hover:bg-info/10"
                  >
                    {acting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Extend +30m
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => runAction("cancel")}
                    disabled={acting}
                    className="border-error/30 text-error hover:bg-error/10"
                  >
                    <Ban className="size-3.5" />
                    Cancel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => runAction("verify")}
                    disabled={acting}
                    className="border-success/30 text-success hover:bg-success/10"
                  >
                    <BadgeCheck className="size-3.5" />
                    Mark verified
                  </Button>
                </>
              )}
              {!isPending && (
                <span className="text-xs text-muted-foreground">
                  No actions available — intent is{" "}
                  <span className="text-mono uppercase">{intent.status}</span>.
                </span>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DetailField({
  icon,
  label,
  value,
  sub,
  mono,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <p
        className={`mt-1 truncate text-sm text-foreground ${mono ? "text-mono" : ""}`}
        title={value}
      >
        {value}
      </p>
      {sub && (
        <p className="mt-0.5 truncate text-mono text-[10px] text-muted-foreground/80">
          {sub}
        </p>
      )}
    </div>
  );
}

function IntentStatusBadge({ status }: { status: IntentStatus }) {
  const map: Record<IntentStatus, { class: string; icon: React.ReactNode }> = {
    PENDING: {
      class: "border-warning/40 bg-warning/10 text-warning",
      icon: <Clock className="mr-1 size-3" />,
    },
    VERIFIED: {
      class: "border-success/40 bg-success/10 text-success",
      icon: <CheckCircle2 className="mr-1 size-3" />,
    },
    EXPIRED: {
      class: "border-error/40 bg-error/10 text-error",
      icon: <XCircle className="mr-1 size-3" />,
    },
    CANCELLED: {
      class: "border-muted-foreground/40 bg-muted/10 text-muted-foreground",
      icon: <Ban className="mr-1 size-3" />,
    },
  };
  const s = map[status];
  return (
    <Badge variant="outline" className={`gap-0.5 text-[10px] ${s.class}`}>
      {s.icon}
      {status}
    </Badge>
  );
}

function TxnStatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    VERIFIED: "border-success/30 bg-success/10 text-success",
    PENDING: "border-warning/30 bg-warning/10 text-warning",
    FAILED: "border-error/30 bg-error/10 text-error",
    DISPUTED: "border-info/30 bg-info/10 text-info",
    REFUNDED: "border-muted-foreground/30 bg-muted/10 text-muted-foreground",
  };
  return (
    <Badge
      variant="outline"
      className={`shrink-0 text-[9px] uppercase ${map[status] || "border-border bg-secondary/40 text-muted-foreground"}`}
    >
      {status}
    </Badge>
  );
}
