"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Hash,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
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

interface LogEntry {
  at?: string;
  event?: string;
  detail?: string;
  [k: string]: unknown;
}

interface WebhookDetailData {
  transaction: {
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
    parsedAt: string;
    createdAt: string;
    webhookDelivered: boolean;
    webhookAttempts: number;
    webhookLastAttemptAt: string | null;
    webhookResponseCode: number | null;
    deviceName: string | null;
    merchantKey: {
      id: string;
      label: string;
      keyPreview: string;
      webhookUrl: string | null;
      webhookSecret: string | null;
    } | null;
    logs: LogEntry[];
  };
  payload: Record<string, unknown> | null;
  auditEvents: {
    id: string;
    category: string;
    action: string;
    severity: string;
    message: string;
    detail: string | null;
    createdAt: string;
  }[];
  headers: {
    signature: string;
    timestamp: string;
    contentType: string;
  } | null;
}

interface WebhookDeliverySheetProps {
  transactionId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: () => void;
}

export function WebhookDeliverySheet({
  transactionId,
  open,
  onOpenChange,
  onUpdated,
}: WebhookDeliverySheetProps) {
  const [data, setData] = useState<WebhookDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    if (!transactionId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/webhooks/${encodeURIComponent(transactionId)}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error(j.error || "Failed to load webhook detail.");
        return;
      }
      const json: WebhookDetailData = await res.json();
      setData(json);
    } catch {
      toast.error("Network error.");
    } finally {
      setLoading(false);
    }
  }, [transactionId]);

  useEffect(() => {
    if (open && transactionId) load();
    if (!open) {
      setData(null);
      setRetrying(false);
    }
  }, [open, transactionId, load]);

  const retry = useCallback(async () => {
    if (!transactionId) return;
    setRetrying(true);
    try {
      const res = await fetch(
        `/api/transactions/${encodeURIComponent(transactionId)}/retry-webhook`,
        { method: "POST" },
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Retry failed.");
        return;
      }
      toast.success(
        json.ok
          ? `Webhook delivered (HTTP ${json.responseCode}).`
          : `Retry attempted (HTTP ${json.responseCode || json.error}).`,
      );
      await load();
      onUpdated?.();
    } catch {
      toast.error("Network error.");
    } finally {
      setRetrying(false);
    }
  }, [transactionId, load, onUpdated]);

  const copyPayload = useCallback(() => {
    if (!data?.payload) return;
    navigator.clipboard
      .writeText(JSON.stringify(data.payload, null, 2))
      .then(() => toast.success("Payload copied."))
      .catch(() => toast.error("Copy failed."));
  }, [data]);

  const copyDeepLink = useCallback(() => {
    if (!transactionId) return;
    const url = `${window.location.origin}${window.location.pathname}#webhook/${transactionId}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Deep link copied."))
      .catch(() => toast.error("Copy failed."));
  }, [transactionId]);

  const txn = data?.transaction;
  const webhookEvents: LogEntry[] = txn
    ? (txn.logs || []).filter(
        (l) =>
          l.event &&
          (l.event.startsWith("WEBHOOK") ||
            String(l.event).toLowerCase().includes("webhook")),
      )
    : [];
  const otherEvents: LogEntry[] = txn
    ? (txn.logs || []).filter(
        (l) => !l.event || !String(l.event).toLowerCase().includes("webhook"),
      )
    : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-xl md:max-w-2xl"
      >
        {/* Header */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          {txn ? (
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <PlatformPill platform={txn.platform} />
                  <DeliveryBadge
                    delivered={txn.webhookDelivered}
                    attempts={txn.webhookAttempts}
                  />
                  <Badge variant="outline" className="rounded text-[10px]">
                    <Webhook className="mr-1 size-2.5" />
                    {txn.webhookAttempts} {txn.webhookAttempts === 1 ? "attempt" : "attempts"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <SheetTitle className="text-mono text-base font-semibold text-foreground">
                    {txn.transactionId}
                  </SheetTitle>
                  <button
                    onClick={copyDeepLink}
                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    aria-label="Copy deep link"
                    title="Copy deep link"
                  >
                    <Link2 className="size-3.5" />
                  </button>
                </div>
                <SheetDescription className="flex items-center gap-1.5 text-xs">
                  <Clock className="size-3" />
                  {formatDateTime(txn.createdAt)}
                  <span className="text-muted-foreground/60">·</span>
                  <span className="text-muted-foreground">
                    {timeAgo(txn.createdAt)}
                  </span>
                </SheetDescription>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Net amount
                </p>
                <p className="text-mono text-2xl font-bold text-foreground">
                  {formatBDT(txn.netAmount)}
                </p>
                <div className="mt-0.5 flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
                  <span>Gross {formatBDT(txn.grossAmount)}</span>
                  {txn.cashoutCharge > 0 && (
                    <>
                      <span className="text-muted-foreground/60">·</span>
                      <span>Fee {formatBDT(txn.cashoutCharge)}</span>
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
          {loading && !txn ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 w-full animate-shimmer rounded-md bg-secondary/40"
                />
              ))}
            </div>
          ) : !txn ? null : (
            <>
              {/* Endpoint summary */}
              <section>
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Globe className="size-3" />
                  Endpoint
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <DetailField
                    icon={<Globe className="size-3.5" />}
                    label="Webhook URL"
                    value={txn.merchantKey?.webhookUrl || "Not configured"}
                    mono
                    full
                  />
                  <DetailField
                    icon={<KeyRound className="size-3.5" />}
                    label="Merchant key"
                    value={txn.merchantKey?.label || "Unassigned"}
                    sub={
                      txn.merchantKey
                        ? `pgw_live_…${txn.merchantKey.keyPreview}`
                        : undefined
                    }
                  />
                  <DetailField
                    icon={<Zap className="size-3.5" />}
                    label="Signing secret"
                    value={
                      txn.merchantKey?.webhookSecret
                        ? `whsec_••••••••${txn.merchantKey.webhookSecret.slice(-4)}`
                        : "Not configured"
                    }
                    mono
                  />
                </div>
              </section>

              {/* Last response */}
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Activity className="size-3" />
                  Latest delivery
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Status
                    </p>
                    <p
                      className={`mt-1 text-sm font-semibold ${
                        txn.webhookDelivered
                          ? "text-success"
                          : txn.webhookAttempts > 0
                            ? "text-error"
                            : "text-muted-foreground"
                      }`}
                    >
                      {txn.webhookDelivered
                        ? "Delivered"
                        : txn.webhookAttempts > 0
                          ? "Failed"
                          : "Pending"}
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Response
                    </p>
                    <p
                      className={`mt-1 text-mono text-sm font-semibold ${
                        txn.webhookResponseCode === null
                          ? "text-muted-foreground"
                          : txn.webhookResponseCode >= 200 &&
                              txn.webhookResponseCode < 300
                            ? "text-success"
                            : "text-error"
                      }`}
                    >
                      {txn.webhookResponseCode === null
                        ? "—"
                        : txn.webhookResponseCode}
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Last attempt
                    </p>
                    <p
                      className="mt-1 truncate text-mono text-xs text-foreground"
                      title={txn.webhookLastAttemptAt || undefined}
                    >
                      {txn.webhookLastAttemptAt
                        ? timeAgo(txn.webhookLastAttemptAt)
                        : "—"}
                    </p>
                  </div>
                </div>
              </section>

              {/* Delivery attempt timeline */}
              <section>
                <h3 className="mb-2 flex items-center justify-between gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="size-3" />
                    Delivery history
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {webhookEvents.length} event{webhookEvents.length === 1 ? "" : "s"}
                  </Badge>
                </h3>
                {webhookEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-center">
                    <Activity className="size-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">
                      No delivery attempts logged yet.
                    </p>
                    {txn.merchantKey?.webhookUrl && (
                      <p className="text-[10px] text-muted-foreground/70">
                        Use “Retry webhook” below to fire the first delivery.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="relative space-y-2 pl-2">
                    {webhookEvents
                      .slice()
                      .reverse()
                      .map((l, i) => {
                        const detail = l.detail || "";
                        const isSuccess = /delivered|success/i.test(detail);
                        const isFail = /fail|error|timeout|5xx/i.test(detail);
                        return (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.2, delay: i * 0.04 }}
                            className="relative flex items-start gap-2.5 rounded-md border border-border bg-secondary/20 px-3 py-2"
                          >
                            <div className="absolute -left-[7px] top-3 size-2 rounded-full bg-border" />
                            <div className="mt-0.5 shrink-0">
                              {isSuccess ? (
                                <CheckCircle2 className="size-3.5 text-success" />
                              ) : isFail ? (
                                <XCircle className="size-3.5 text-error" />
                              ) : (
                                <Clock className="size-3.5 text-warning" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-foreground">
                                  {l.event || "WEBHOOK_EVENT"}
                                </span>
                                {l.at && (
                                  <span
                                    className="shrink-0 text-mono text-[10px] text-muted-foreground"
                                    title={formatDateTime(l.at)}
                                  >
                                    {timeAgo(l.at)}
                                  </span>
                                )}
                              </div>
                              {l.detail && (
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {l.detail}
                                </p>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                  </div>
                )}
              </section>

              {/* Raw payload preview */}
              {data?.payload && (
                <section>
                  <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Send className="size-3" />
                    Webhook payload
                  </h3>
                  <div className="group relative">
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-secondary/30 p-3 text-mono text-xs leading-relaxed text-foreground scrollbar-thin">
                      {JSON.stringify(data.payload, null, 2)}
                    </pre>
                    <button
                      onClick={copyPayload}
                      className="absolute right-2 top-2 rounded border border-border bg-card/80 p-1.5 text-muted-foreground opacity-0 backdrop-blur transition-opacity hover:text-foreground group-hover:opacity-100"
                      aria-label="Copy payload"
                    >
                      <Copy className="size-3" />
                    </button>
                  </div>
                  {data.headers && (
                    <div className="mt-2 grid grid-cols-1 gap-2 text-[10px] sm:grid-cols-3">
                      <HeaderChip
                        label="X-Gateway-Signature"
                        value={data.headers.signature}
                      />
                      <HeaderChip
                        label="X-Gateway-Timestamp"
                        value={data.headers.timestamp}
                      />
                      <HeaderChip
                        label="Content-Type"
                        value={data.headers.contentType}
                      />
                    </div>
                  )}
                </section>
              )}

              {/* Other transaction events */}
              {otherEvents.length > 0 && (
                <section>
                  <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Hash className="size-3" />
                    Other transaction events ({otherEvents.length})
                  </h3>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto scrollbar-thin">
                    {otherEvents.slice(0, 10).map((l, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: i * 0.03 }}
                        className="rounded-md border border-border bg-secondary/20 px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {l.event || "EVENT"}
                          </span>
                          {l.at && (
                            <span
                              className="shrink-0 text-mono text-[10px] text-muted-foreground"
                              title={formatDateTime(l.at)}
                            >
                              {timeAgo(l.at)}
                            </span>
                          )}
                        </div>
                        {l.detail && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {l.detail}
                          </p>
                        )}
                      </motion.div>
                    ))}
                  </div>
                </section>
              )}

              {/* Audit events for this transaction */}
              {data && data.auditEvents.length > 0 && (
                <section>
                  <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Activity className="size-3" />
                    Audit trail ({data.auditEvents.length})
                  </h3>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto scrollbar-thin">
                    {data.auditEvents.slice(0, 15).map((e, i) => (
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
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        {txn && (
          <div className="border-t border-border bg-card px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                Actions
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={retry}
                disabled={
                  retrying || !txn.merchantKey?.webhookUrl
                }
                className="border-info/30 text-info hover:bg-info/10"
              >
                {retrying ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Retry webhook
              </Button>
            </div>
            {!txn.merchantKey?.webhookUrl && (
              <p className="mt-2 text-[10px] text-muted-foreground">
                No webhook URL configured on this merchant key — configure one
                in the API Keys view to enable deliveries.
              </p>
            )}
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
  full,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  mono?: boolean;
  full?: boolean;
}) {
  return (
    <div
      className={`rounded-md border border-border bg-secondary/20 px-3 py-2.5 ${full ? "col-span-2" : ""}`}
    >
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

function HeaderChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border bg-secondary/30 px-2 py-1.5">
      <p className="text-[9px] uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 truncate text-mono text-[10px] text-foreground">
        {value}
      </p>
    </div>
  );
}

function DeliveryBadge({
  delivered,
  attempts,
}: {
  delivered: boolean;
  attempts: number;
}) {
  if (delivered) {
    return (
      <Badge
        variant="outline"
        className="border-success/40 bg-success/10 text-success text-[10px]"
      >
        <CheckCircle2 className="mr-1 size-3" />
        Delivered
      </Badge>
    );
  }
  if (attempts > 0) {
    return (
      <Badge
        variant="outline"
        className="border-error/40 bg-error/10 text-error text-[10px]"
      >
        <XCircle className="mr-1 size-3" />
        Failed
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-warning/40 bg-warning/10 text-warning text-[10px]"
    >
      <Clock className="mr-1 size-3" />
      Pending
    </Badge>
  );
}
