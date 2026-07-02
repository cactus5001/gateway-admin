"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  GitBranch,
  Hash,
  Link2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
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
import {
  PlatformPill,
  TxnStatusBadge,
} from "./primitives";
import {
  StatusFlowDiagram,
  TransactionTimeline,
  WebhookSubTimeline,
  type MerchantContext,
} from "./transaction-timeline";
import {
  useTransactionStore,
  type TransactionRow,
} from "@/lib/stores/realtime-store";
import {
  formatBDT,
  formatDateTime,
  timeAgo,
} from "@/lib/format";

interface LogEntry {
  at?: string;
  event?: string;
  detail?: string;
  [k: string]: unknown;
}

interface TransactionDetailSheetProps {
  txnId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TransactionDetailSheet({
  txnId,
  open,
  onOpenChange,
}: TransactionDetailSheetProps) {
  const transactions = useTransactionStore((s) => s.transactions);
  const updateStatus = useTransactionStore((s) => s.updateStatus);
  const upsertTransaction = useTransactionStore((s) => s.upsertTransaction);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [merchantCtx, setMerchantCtx] = useState<MerchantContext | null>(null);
  // Bump on every status change / webhook retry so the timeline refetches.
  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0);

  const handleMerchantContext = useCallback((ctx: MerchantContext) => {
    setMerchantCtx(ctx);
  }, []);

  // Find the txn from the store (so realtime updates reflect live)
  const txn = txnId
    ? transactions.find((t) => t.id === txnId) ?? null
    : null;

  // Reset merchant context + busy state when the txn id changes / sheet closes.
  useEffect(() => {
    if (!open) {
      setBusy(false);
      setRetrying(false);
    }
  }, [open]);

  useEffect(() => {
    setMerchantCtx(null);
  }, [txnId]);

  const changeStatus = useCallback(
    async (status: TransactionRow["status"]) => {
      if (!txn) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/transactions/${txn.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Status update failed.");
          return;
        }
        updateStatus(txn.id, status);
        setTimelineRefreshKey((k) => k + 1);
        toast.success(`Marked ${status.toLowerCase()}.`);
      } catch {
        toast.error("Network error.");
      } finally {
        setBusy(false);
      }
    },
    [txn, updateStatus],
  );

  const retryWebhook = useCallback(async () => {
    if (!txn) return;
    setRetrying(true);
    try {
      const res = await fetch(`/api/transactions/${txn.id}/retry-webhook`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Webhook retry failed.");
        return;
      }
      if (json.transaction) {
        upsertTransaction(json.transaction);
      }
      setTimelineRefreshKey((k) => k + 1);
      toast.success("Webhook retry dispatched.");
    } catch {
      toast.error("Network error.");
    } finally {
      setRetrying(false);
    }
  }, [txn, upsertTransaction]);

  const copyDeepLink = useCallback(() => {
    if (!txn) return;
    const url = `${window.location.origin}${window.location.pathname}#txn/${txn.id}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Deep link copied to clipboard."))
      .catch(() => toast.error("Copy failed."));
  }, [txn]);

  if (!txn) return null;

  const rawBody =
    txn.rawSmsBody || txn.rawNotificationBody || "(no raw body captured)";
  const logs: LogEntry[] = Array.isArray(txn.logs) ? txn.logs : [];
  const captureIcon =
    txn.captureMethod === "SMS" ? (
      <MessageSquare className="size-3.5 text-muted-foreground" />
    ) : (
      <Bell className="size-3.5 text-info" />
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-xl md:max-w-2xl"
      >
        {/* Header section */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <PlatformPill platform={txn.platform} />
                <TxnStatusBadge status={txn.status} />
                <Badge variant="outline" className="rounded font-medium">
                  {txn.transactionType.replace("_", " ")}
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
                <span className="text-muted-foreground">{timeAgo(txn.createdAt)}</span>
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
        </SheetHeader>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto scrollbar-thin px-6 py-5">
          {/* Parsed fields grid */}
          <section>
            <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Hash className="size-3" />
              Parsed fields
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <DetailField
                icon={<Smartphone className="size-3.5" />}
                label="Sender number"
                value={txn.senderNumber}
                mono
              />
              <DetailField
                icon={captureIcon}
                label="Capture method"
                value={txn.captureMethod}
              />
              <DetailField
                icon={<CreditCard className="size-3.5" />}
                label="Transaction type"
                value={txn.transactionType.replace("_", " ")}
              />
              <DetailField
                icon={<Smartphone className="size-3.5" />}
                label="Device"
                value={txn.deviceName || "Unassigned"}
              />
            </div>
          </section>

          {/* Status flow + lifecycle timeline */}
          <section>
            <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <GitBranch className="size-3" />
              Status flow
            </h3>
            <StatusFlowDiagram current={txn.status} />
            <h4 className="mb-2 mt-5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Activity className="size-3" />
              Status timeline
            </h4>
            <TransactionTimeline
              txnId={txn.id}
              refreshKey={timelineRefreshKey}
              onMerchantContext={handleMerchantContext}
            />
          </section>

          {/* Raw body */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <MessageSquare className="size-3" />
              Raw {txn.captureMethod.toLowerCase()} body
            </h3>
            <div className="group relative">
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-secondary/30 p-3 text-mono text-xs leading-relaxed text-foreground scrollbar-thin">
                {rawBody}
              </pre>
              <button
                onClick={() => {
                  navigator.clipboard
                    .writeText(rawBody)
                    .then(() => toast.success("Raw body copied."))
                    .catch(() => toast.error("Copy failed."));
                }}
                className="absolute right-2 top-2 rounded border border-border bg-card/80 p-1.5 text-muted-foreground opacity-0 backdrop-blur transition-opacity hover:text-foreground group-hover:opacity-100"
                aria-label="Copy raw body"
              >
                <Copy className="size-3" />
              </button>
            </div>
          </section>

          {/* Webhook delivery */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Zap className="size-3" />
              Webhook delivery
            </h3>
            <div className="rounded-md border border-border bg-secondary/20 p-4">
              {/* Inline warning if no webhook URL configured for merchant */}
              {merchantCtx && !merchantCtx.hasWebhook && (
                <div className="mb-3 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <div>
                    <p className="font-medium">
                      No webhook URL configured for this transaction&apos;s merchant.
                    </p>
                    {merchantCtx.keyLabel && (
                      <p className="mt-0.5 text-[11px] text-warning/80">
                        Merchant key: {merchantCtx.keyLabel}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {/* Inline info if no merchant key assigned at all */}
              {merchantCtx && !merchantCtx.hasKey && (
                <div className="mb-3 flex items-start gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-xs text-info">
                  <Bell className="mt-0.5 size-3.5 shrink-0" />
                  <p className="font-medium">
                    No merchant key assigned — webhook delivery is not applicable.
                  </p>
                </div>
              )}

              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {txn.webhookDelivered ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <XCircle className="size-4 text-error" />
                  )}
                  <span className="text-sm font-medium text-foreground">
                    {txn.webhookDelivered ? "Delivered" : "Not delivered"}
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className={
                    txn.webhookDelivered
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-error/30 bg-error/10 text-error"
                  }
                >
                  {txn.webhookAttempts} {txn.webhookAttempts === 1 ? "attempt" : "attempts"}
                </Badge>
              </div>

              {/* Webhook timeline */}
              <div className="space-y-1.5">
                <WebhookStep
                  label="Transaction captured"
                  done
                  time={txn.parsedAt}
                />
                <WebhookStep
                  label="Webhook dispatched"
                  done={txn.webhookAttempts > 0}
                  time={txn.webhookAttempts > 0 ? txn.createdAt : null}
                />
                <WebhookStep
                  label="Delivery confirmed"
                  done={txn.webhookDelivered}
                  time={txn.webhookDelivered ? txn.createdAt : null}
                  responseCode={txn.webhookResponseCode}
                />
              </div>

              {/* Mini sub-timeline of delivery attempts */}
              <WebhookSubTimeline
                attempts={txn.webhookAttempts}
                lastAttemptAt={
                  (txn as TransactionRow & { webhookLastAttemptAt?: string | null })
                    .webhookLastAttemptAt ?? null
                }
                delivered={txn.webhookDelivered}
                responseCode={txn.webhookResponseCode ?? null}
              />

              {!txn.webhookDelivered && txn.webhookAttempts < 5 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={retryWebhook}
                  disabled={retrying}
                >
                  {retrying ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  Retry webhook
                </Button>
              )}
            </div>
          </section>

          {/* Audit log timeline */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Activity className="size-3" />
              Audit log ({logs.length})
            </h3>
            <div className="max-h-56 space-y-1.5 overflow-y-auto scrollbar-thin">
              {logs.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-center">
                  <Activity className="size-4 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">No log entries.</p>
                </div>
              ) : (
                logs.map((l, i) => (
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
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {l.detail}
                      </p>
                    )}
                  </motion.div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Footer actions */}
        <div className="border-t border-border bg-card px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-auto text-[10px] uppercase tracking-wider text-muted-foreground">
              Update status
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => changeStatus("VERIFIED")}
              disabled={busy || txn.status === "VERIFIED"}
              className="border-success/30 text-success hover:bg-success/10"
            >
              <CheckCircle2 className="size-3.5" />
              Verify
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => changeStatus("DISPUTED")}
              disabled={busy || txn.status === "DISPUTED"}
              className="border-info/30 text-info hover:bg-info/10"
            >
              <ArrowRight className="size-3.5" />
              Dispute
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => changeStatus("FAILED")}
              disabled={busy || txn.status === "FAILED"}
              className="border-error/30 text-error hover:bg-error/10"
            >
              <XCircle className="size-3.5" />
              Fail
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => changeStatus("REFUNDED")}
              disabled={busy || txn.status === "REFUNDED"}
            >
              <Send className="size-3.5" />
              Refund
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetailField({
  icon,
  label,
  value,
  mono,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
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
    </div>
  );
}

function WebhookStep({
  label,
  done,
  time,
  responseCode,
}: {
  label: string;
  done: boolean;
  time: string | null;
  responseCode?: number | null;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex items-center">
        {done ? (
          <CheckCircle2 className="size-3.5 text-success" />
        ) : (
          <div className="size-3.5 rounded-full border-2 border-muted-foreground/30" />
        )}
      </div>
      <span
        className={`text-xs ${done ? "text-foreground" : "text-muted-foreground"}`}
      >
        {label}
      </span>
      {responseCode !== null && responseCode !== undefined && done && (
        <Badge
          variant="outline"
          className={`ml-auto text-[10px] ${
            responseCode >= 200 && responseCode < 300
              ? "border-success/30 bg-success/10 text-success"
              : "border-error/30 bg-error/10 text-error"
          }`}
        >
          {responseCode}
        </Badge>
      )}
      {time && responseCode === undefined && (
        <span className="ml-auto text-mono text-[10px] text-muted-foreground">
          {timeAgo(time)}
        </span>
      )}
    </div>
  );
}
