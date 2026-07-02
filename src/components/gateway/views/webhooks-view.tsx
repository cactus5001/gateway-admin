"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Filter,
  Loader2,
  MoreVertical,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
  Webhook,
  XCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "../primitives";
import { PlatformPill } from "../primitives";
import { formatBDT, formatDateTime, formatNumber, timeAgo } from "@/lib/format";
import { useAppStore } from "@/lib/stores/app-store";
import { WebhookDeliverySheet } from "../webhook-delivery-sheet";

interface MerchantKeyInfo {
  label: string;
  keyPreview: string;
  webhookUrl: string | null;
}

interface WebhookInfo {
  delivered: boolean;
  attempts: number;
  lastAttemptAt: string | null;
  responseCode: number | null;
  deliveryStatus: "delivered" | "failed" | "pending";
}

interface WebhookRow {
  id: string;
  transactionId: string;
  platform: "bKash" | "Nagad";
  transactionType: string;
  senderNumber: string;
  netAmount: number;
  grossAmount: number;
  status: "PENDING" | "VERIFIED" | "FAILED" | "DISPUTED" | "REFUNDED";
  createdAt: string;
  deviceName: string | null;
  merchantKey: MerchantKeyInfo | null;
  webhook: WebhookInfo;
}

interface WebhookStats {
  total: number;
  delivered: number;
  failed: number;
  pending: number;
  totalAttempts: number;
  successRate: number;
}

export function WebhooksView() {
  const setView = useAppStore((s) => s.setView);
  const [rows, setRows] = useState<WebhookRow[]>([]);
  const [stats, setStats] = useState<WebhookStats>({
    total: 0,
    delivered: 0,
    failed: 0,
    pending: 0,
    totalAttempts: 0,
    successRate: 0,
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("ALL");
  const [platform, setPlatform] = useState("ALL");
  const [q, setQ] = useState("");
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [lastChecked, setLastChecked] = useState<Date>(new Date());
  const [bulkRetrying, setBulkRetrying] = useState(false);

  // Row selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const openDetail = (id: string) => {
    setDetailId(id);
    setDetailOpen(true);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "ALL") params.set("status", status);
      if (platform !== "ALL") params.set("platform", platform);
      if (q) params.set("q", q);
      const res = await fetch(`/api/webhooks?${params}`, { cache: "no-store" });
      const json = await res.json();
      setRows(json.rows || []);
      setStats(
        json.stats || {
          total: 0,
          delivered: 0,
          failed: 0,
          pending: 0,
          totalAttempts: 0,
          successRate: 0,
        },
      );
      setTotal(json.total || 0);
      setLastChecked(new Date());
    } catch {
      toast.error("Failed to load webhook deliveries.");
    } finally {
      setLoading(false);
    }
  }, [status, platform, q]);

  useEffect(() => {
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [load]);

  // Deep-link handler: opens the delivery sheet for a specific transaction id
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) {
        setDetailId(detail);
        setDetailOpen(true);
      }
    };
    window.addEventListener("gw:open-webhook-detail", handler);
    return () => window.removeEventListener("gw:open-webhook-detail", handler);
  }, []);

  // Selection helpers
  const allSelected = rows.length > 0 && selectedIds.size === rows.length;
  const someSelected = selectedIds.size > 0 && !allSelected;
  const selectedFailedCount = rows.filter(
    (r) => selectedIds.has(r.id) && r.webhook.deliveryStatus === "failed",
  ).length;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  }

  function toggleSelectRow(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function bulkRetryFailed() {
    const failedIds = rows
      .filter(
        (r) =>
          selectedIds.has(r.id) &&
          r.webhook.deliveryStatus === "failed" &&
          r.merchantKey?.webhookUrl,
      )
      .map((r) => r.id);
    if (failedIds.length === 0) {
      toast.error("No retryable failed deliveries selected.");
      return;
    }
    setBulkRetrying(true);
    try {
      const res = await fetch("/api/webhooks/bulk-retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: failedIds }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Bulk retry failed.");
        return;
      }
      toast.success(
        `Bulk retry complete: ${data.succeeded} succeeded, ${data.failed} failed out of ${data.retried}.`,
      );
      clearSelection();
      load();
    } catch {
      toast.error("Network error during bulk retry.");
    } finally {
      setBulkRetrying(false);
    }
  }

  async function retryWebhook(row: WebhookRow) {
    if (!row.merchantKey?.webhookUrl) {
      toast.error("No webhook URL configured for this merchant key.");
      return;
    }
    setRetryingId(row.id);
    try {
      const res = await fetch(`/api/transactions/${row.id}/retry-webhook`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Retry failed.");
        return;
      }
      const result = data as {
        ok: boolean;
        responseCode: number | null;
        error?: string;
      };
      toast.success(
        result.ok
          ? `Webhook delivered (HTTP ${result.responseCode}).`
          : `Retry failed (HTTP ${result.responseCode || result.error}).`,
      );
      load();
    } catch {
      toast.error("Network error during retry.");
    } finally {
      setRetryingId(null);
    }
  }

  function copyTxnId(transactionId: string) {
    navigator.clipboard
      .writeText(transactionId)
      .then(() => toast.success("Transaction ID copied."))
      .catch(() => toast.error("Copy failed."));
  }

  // Active filter count for badge
  const activeFilterCount = [status !== "ALL", platform !== "ALL", q !== ""].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">Webhook deliveries</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track and retry merchant webhook deliveries for verified transactions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-[10px] text-muted-foreground">
            <span className="live-dot size-1.5 rounded-full bg-success text-success" />
            Live data feed
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setView("reports");
                  setTimeout(() => {
                    window.dispatchEvent(
                      new CustomEvent("gw:open-report-dialog", {
                        detail: {
                          type: "transaction_export",
                          format: "csv",
                          filters: {
                            platform,
                            // Map webhook delivery status filter onto txn status:
                            // delivered → VERIFIED, failed → FAILED, pending → PENDING
                            status:
                              status === "delivered"
                                ? "VERIFIED"
                                : status === "failed"
                                  ? "FAILED"
                                  : status === "pending"
                                    ? "PENDING"
                                    : "ALL",
                            dateRange: "30d",
                          },
                        },
                      }),
                    );
                  }, 300);
                }}
                className="text-info"
                title="Export webhook deliveries as a scheduled report"
              >
                <CalendarClock className="size-3.5" />
                Export deliveries
              </Button>
              <Button variant="outline" size="sm" onClick={load} disabled={loading}>
                {loading ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Refresh
              </Button>
            </div>
            <span className="text-[9px] text-muted-foreground">
              Last checked {timeAgo(lastChecked.toISOString())}
            </span>
          </div>
        </div>
      </div>

      {/* Stat strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={<CheckCircle2 className="size-3.5" />}
          label="Delivered"
          value={formatNumber(stats.delivered)}
          sub="successful deliveries"
          tone="success"
        />
        <StatCard
          icon={<XCircle className="size-3.5" />}
          label="Failed"
          value={formatNumber(stats.failed)}
          sub="need retry"
          tone="error"
        />
        <StatCard
          icon={<Clock className="size-3.5" />}
          label="Pending"
          value={formatNumber(stats.pending)}
          sub="awaiting first attempt"
          tone="warning"
        />
        <StatCard
          icon={<TrendingUp className="size-3.5" />}
          label="Success rate"
          value={`${stats.successRate.toFixed(1)}%`}
          sub={`${formatNumber(stats.totalAttempts)} total attempts`}
          tone="info"
        />
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search transaction ID..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
        </div>
        {/* Divider */}
        <div className="hidden h-6 w-px bg-border sm:block" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
          </SelectContent>
        </Select>
        <Select value={platform} onValueChange={setPlatform}>
          <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All platforms</SelectItem>
            <SelectItem value="bKash">bKash</SelectItem>
            <SelectItem value="Nagad">Nagad</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={load} disabled={loading}>
          Apply
        </Button>
        {activeFilterCount > 0 && (
          <Badge variant="outline" className="border-info/40 bg-info/10 text-info text-[10px]">
            <Filter className="mr-1 size-3" />
            {activeFilterCount} active
          </Badge>
        )}
      </div>

      {/* Table */}
      {loading && rows.length === 0 ? (
        <div className="scan-line gradient-border-card relative overflow-hidden rounded-lg border border-border bg-card">
          <div className="max-h-[calc(100vh-380px)] overflow-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
                <TableRow className="border-border hover:bg-transparent">
                  {Array.from({ length: 11 }).map((_, i) => (
                    <TableHead
                      key={i}
                      className="text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      <div className="skeleton-row h-3 w-16 rounded bg-secondary/60" />
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="border-border">
                    {Array.from({ length: 11 }).map((_, j) => (
                      <TableCell key={j}>
                        <div
                          className="skeleton-row h-4 w-full rounded bg-secondary/60"
                          style={{
                            animationDelay: `-${Math.min(i * 0.18, 1.2)}s`,
                          }}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title="No webhook deliveries yet"
          description="Deliveries appear here when merchants verify payments via the public API with a webhook-configured key. Use the API test console to trigger one."
          tone="info"
        />
      ) : (
        <div className="gradient-border-card relative overflow-hidden rounded-lg border border-border bg-card">
          <div className="max-h-[calc(100vh-380px)] overflow-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="w-10 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <Checkbox
                      checked={allSelected}
                      ref={(el) => {
                        if (el) {
                          (el as HTMLButtonElement & { indeterminate?: boolean }).indeterminate = someSelected;
                        }
                      }}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all rows"
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Created</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Platform</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Transaction ID</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Merchant key</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Webhook URL</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider text-muted-foreground">Amount</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Attempts</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Response</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, i) => (
                  <motion.tr
                    key={row.id}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(i * 0.02, 0.3) }}
                    onClick={() => openDetail(row.id)}
                    className={`row-hover-accent row-hover-gradient cursor-pointer border-t border-border text-xs transition-colors hover:bg-secondary/40 ${
                      selectedIds.has(row.id) ? "bg-info/5" : ""
                    }`}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(row.id)}
                        onCheckedChange={() => toggleSelectRow(row.id)}
                        aria-label={`Select row ${row.transactionId}`}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-mono text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </TableCell>
                    <TableCell>
                      <PlatformPill platform={row.platform} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="max-w-[140px] truncate text-mono text-[11px] text-foreground">
                          {row.transactionId}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            copyTxnId(row.transactionId);
                          }}
                          className="rounded p-1 text-muted-foreground hover:text-foreground"
                          aria-label="Copy transaction ID"
                        >
                          <Copy className="size-3" />
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.merchantKey ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-foreground">{row.merchantKey.label}</span>
                          <span className="text-mono text-[10px] text-muted-foreground">
                            pgw_live_…{row.merchantKey.keyPreview}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {row.merchantKey?.webhookUrl ? (
                        <TooltipProvider delayDuration={150}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="block max-w-[200px] truncate text-mono text-[10px] text-muted-foreground">
                                {row.merchantKey.webhookUrl}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              className="max-w-[400px] break-all text-mono text-[10px]"
                            >
                              {row.merchantKey.webhookUrl}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        <span className="text-error">Not configured</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-mono font-medium text-foreground">
                      {formatBDT(row.netAmount)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-mono text-foreground">
                          {formatNumber(row.webhook.attempts)}
                        </span>
                        {row.webhook.lastAttemptAt && (
                          <span className="text-[10px] text-muted-foreground">
                            {timeAgo(row.webhook.lastAttemptAt)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ResponseCode code={row.webhook.responseCode} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <DeliveryStatusBadge status={row.webhook.deliveryStatus} />
                        {row.webhook.deliveryStatus === "failed" && row.merchantKey?.webhookUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1.5 text-[10px] text-info hover:bg-info/10 hover:text-info"
                            disabled={retryingId === row.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              retryWebhook(row);
                            }}
                          >
                            {retryingId === row.id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <RotateCcw className="size-3" />
                            )}
                            Retry
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                            aria-label="Open actions menu"
                          >
                            <MoreVertical className="size-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem
                            onSelect={(e) => {
                              e.preventDefault();
                              openDetail(row.id);
                            }}
                          >
                            <Receipt className="mr-2 size-3.5" />
                            View delivery details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!row.merchantKey?.webhookUrl || retryingId === row.id}
                            onSelect={(e) => {
                              e.preventDefault();
                              retryWebhook(row);
                            }}
                          >
                            {retryingId === row.id ? (
                              <Loader2 className="mr-2 size-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="mr-2 size-3.5" />
                            )}
                            Retry webhook
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={(e) => {
                              e.preventDefault();
                              copyTxnId(row.transactionId);
                            }}
                          >
                            <Copy className="mr-2 size-3.5" />
                            Copy transaction ID
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={(e) => {
                              e.preventDefault();
                              toast.info(
                                "Switch to the Transactions tab to see this row in the ledger.",
                              );
                            }}
                          >
                            <Receipt className="mr-2 size-3.5" />
                            View in transactions
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </motion.tr>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Bulk action bar */}
          <AnimatePresence>
            {selectedIds.size > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.2 }}
                className="sticky bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-3 border-t border-border frosted-panel px-4 py-3"
              >
                <span className="text-xs text-muted-foreground">
                  {selectedIds.size} deliver{selectedIds.size === 1 ? "y" : "ies"} selected
                  {selectedFailedCount > 0 && (
                    <span className="ml-1 text-error">
                      ({selectedFailedCount} failed)
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearSelection}
                  >
                    <X className="size-3.5" />
                    Clear selection
                  </Button>
                  <Button
                    size="sm"
                    disabled={selectedFailedCount === 0 || bulkRetrying}
                    onClick={bulkRetryFailed}
                  >
                    {bulkRetrying ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    Retry all failed{selectedFailedCount > 0 ? ` (${selectedFailedCount})` : ""}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Footer */}
      {rows.length > 0 && (
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>
            Showing {rows.length} of {formatNumber(total)} deliveries
          </span>
          <span className="flex items-center gap-1">
            <AlertCircle className="size-3" />
            Auto-refreshes every 20s
          </span>
        </div>
      )}

      <WebhookDeliverySheet
        transactionId={detailId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onUpdated={load}
      />
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone: "success" | "warning" | "error" | "info";
}) {
  const toneClass = {
    success: "text-success",
    warning: "text-warning",
    error: "text-error",
    info: "text-info",
  }[tone];
  const toneVar = {
    success: "var(--success)",
    warning: "var(--warning)",
    error: "var(--error)",
    info: "var(--info)",
  }[tone];
  return (
    <div
      className="gradient-top-border rounded-lg border border-border bg-card p-4 shadow-inner-glow"
      style={{ "--gradient-color": toneVar } as React.CSSProperties}
    >
      <div className="flex items-center gap-2">
        <div
          className="flex size-7 items-center justify-center rounded-full"
          style={{ backgroundColor: `color-mix(in srgb, ${toneVar} 10%, transparent)` }}
        >
          <span className={toneClass}>{icon}</span>
        </div>
        <span className={`text-[10px] uppercase tracking-wider ${toneClass}`}>
          {label}
        </span>
      </div>
      <div className="mt-2 text-2xl font-semibold text-mono text-foreground">{value}</div>
      <div className="mt-0.5 text-[10px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function ResponseCode({ code }: { code: number | null }) {
  if (code === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  let cls = "text-muted-foreground";
  if (code >= 200 && code < 300) cls = "text-success";
  else if (code >= 300 && code < 500) cls = "text-warning";
  else cls = "text-error"; // 5xx or 0
  return <span className={`text-mono ${cls}`}>{code}</span>;
}

function DeliveryStatusBadge({
  status,
}: {
  status: "delivered" | "failed" | "pending";
}) {
  const map = {
    delivered: {
      class: "border-success/40 bg-success/10 text-success",
      icon: <CheckCircle2 className="mr-1 size-3" />,
      label: "Delivered",
    },
    failed: {
      class: "border-error/40 bg-error/10 text-error",
      icon: <XCircle className="mr-1 size-3" />,
      label: "Failed",
    },
    pending: {
      class: "border-warning/40 bg-warning/10 text-warning",
      icon: <Clock className="mr-1 size-3" />,
      label: "Pending",
    },
  } as const;
  const s = map[status];
  return (
    <Badge variant="outline" className={`gap-0.5 text-[10px] ${s.class}`}>
      {s.icon}
      {s.label}
    </Badge>
  );
}
