"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Download,
  Filter,
  Globe,
  History,
  Loader2,
  RefreshCw,
  Search,
  User,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CardSkeleton, EmptyState } from "../primitives";
import { AuditEventDetailSheet } from "../audit-event-detail-sheet";
import { formatDateTime, formatNumber, timeAgo } from "@/lib/format";
import { useAppStore } from "@/lib/stores/app-store";

/* ---------- Types ---------- */

type AuditSeverity = "info" | "success" | "warning" | "error";

interface AuditEventRow {
  id: string;
  category: string;
  action: string;
  severity: AuditSeverity;
  message: string;
  detail: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  actorId: string | null;
  targetId: string | null;
  targetType: string | null;
  createdAt: string;
}

interface Aggregates {
  byCategory: Record<string, number>;
  bySeverity: Record<AuditSeverity, number>;
  byAction?: Record<string, number>;
}

/* ---------- Style maps ---------- */

const CATEGORY_STYLES: Record<
  string,
  { label: string; class: string; dot: string }
> = {
  auth: {
    label: "Auth",
    class: "border-info/30 bg-info/10 text-info",
    dot: "bg-info",
  },
  admin: {
    label: "Admin",
    class: "border-foreground/20 bg-secondary text-foreground",
    dot: "bg-foreground",
  },
  transaction: {
    label: "Transaction",
    class: "border-bkash/30 bg-bkash/10 text-bkash",
    dot: "bg-bkash",
  },
  device: {
    label: "Device",
    class: "border-info/30 bg-info/10 text-info",
    dot: "bg-info",
  },
  webhook: {
    label: "Webhook",
    class: "border-warning/30 bg-warning/10 text-warning",
    dot: "bg-warning",
  },
  api_key: {
    label: "API Key",
    class: "border-foreground/20 bg-secondary text-foreground",
    dot: "bg-foreground",
  },
  payment_intent: {
    label: "Payment",
    class: "border-success/30 bg-success/10 text-success",
    dot: "bg-success",
  },
  system: {
    label: "System",
    class: "border-muted-foreground/30 bg-muted/10 text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

const SEVERITY_DOT: Record<AuditSeverity, string> = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
};

const FALLBACK_CATEGORY = CATEGORY_STYLES.system;
const FALLBACK_SEVERITY_DOT = "bg-muted-foreground";

/* ---------- Component ---------- */

export function AuditLogView() {
  const setView = useAppStore((s) => s.setView);
  const [rows, setRows] = useState<AuditEventRow[]>([]);
  const [total, setTotal] = useState(0);
  const [aggregates, setAggregates] = useState<Aggregates>({
    byCategory: {},
    bySeverity: { info: 0, success: 0, warning: 0, error: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [category, setCategory] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [targetType, setTargetType] = useState("ALL");
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [exporting, setExporting] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (category !== "ALL") params.set("category", category);
      if (severity !== "ALL") params.set("severity", severity);
      if (action !== "ALL") params.set("action", action);
      if (targetType !== "ALL") params.set("targetType", targetType);
      if (q) params.set("q", q);
      const res = await fetch(`/api/audit-events/export?${params}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        toast.error("Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Audit log exported.");
    } catch {
      toast.error("Export failed.");
    } finally {
      setExporting(false);
    }
  }, [category, severity, action, targetType, q]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== "ALL") params.set("category", category);
      if (severity !== "ALL") params.set("severity", severity);
      if (action !== "ALL") params.set("action", action);
      if (targetType !== "ALL") params.set("targetType", targetType);
      if (q) params.set("q", q);
      params.set("limit", "100");
      const res = await fetch(`/api/audit-events?${params}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setRows(json.rows || []);
      setTotal(json.total || 0);
      setAggregates(
        json.aggregates || {
          byCategory: {},
          bySeverity: { info: 0, success: 0, warning: 0, error: 0 },
        },
      );
      setHasLoaded(true);
    } catch {
      toast.error("Failed to load audit events.");
    } finally {
      setLoading(false);
    }
  }, [category, severity, action, targetType, q]);

  useEffect(() => {
    load();
    // auto-refresh every 30s to surface newly-recorded events
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  // Listen for deep-link open requests (from URL hash #audit/<id>)
  useEffect(() => {
    function handler(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      if (id) {
        setDetailEventId(id);
        setDetailOpen(true);
      }
    }
    window.addEventListener("gw:open-audit-detail", handler);
    return () => window.removeEventListener("gw:open-audit-detail", handler);
  }, []);

  const successCount = aggregates.bySeverity.success || 0;
  const warningCount = aggregates.bySeverity.warning || 0;
  const errorCount = aggregates.bySeverity.error || 0;
  const totalCount =
    Object.values(aggregates.bySeverity).reduce((a, b) => a + (b || 0), 0) ||
    total;

  const actionOptions = Object.entries(aggregates.byAction || {}).sort(
    ([, a], [, b]) => b - a,
  );
  const activeFilterCount =
    (category !== "ALL" ? 1 : 0) +
    (severity !== "ALL" ? 1 : 0) +
    (action !== "ALL" ? 1 : 0) +
    (targetType !== "ALL" ? 1 : 0) +
    (q.trim() ? 1 : 0);
  const clearFilters = useCallback(() => {
    setCategory("ALL");
    setSeverity("ALL");
    setAction("ALL");
    setTargetType("ALL");
    setQ("");
  }, []);
  const openDetail = useCallback((id: string) => {
    setDetailEventId(id);
    setDetailOpen(true);
  }, []);

  const showStatSkeletons = !hasLoaded && loading;
  const showTimelineShimmer = loading && rows.length === 0;
  const showEmpty = hasLoaded && !loading && rows.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">Activity log</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only audit trail of every admin, transaction, device, webhook, and API key event.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-[10px] text-muted-foreground">
            <span className="live-dot size-1.5 rounded-full bg-success text-success" />
            Live data feed
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={exporting || rows.length === 0}>
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setView("reports");
              setTimeout(() => {
                window.dispatchEvent(
                  new CustomEvent("gw:open-report-dialog", {
                    detail: {
                      type: "audit_export",
                      format: "csv",
                      filters: {
                        category,
                        severity,
                        dateRange: "30d",
                      },
                    },
                  }),
                );
              }, 300);
            }}
            className="text-info"
            title="Schedule a recurring audit log export"
          >
            <CalendarClock className="size-3.5" />
            Schedule export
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
      </div>

      {/* Stat strip */}
      {showStatSkeletons ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={<History className="size-3.5" />}
            label="Total events"
            value={formatNumber(totalCount)}
            sub="all-time"
            tone="info"
          />
          <StatCard
            icon={<CheckCircle2 className="size-3.5" />}
            label="Success"
            value={formatNumber(successCount)}
            sub="successful operations"
            tone="success"
          />
          <StatCard
            icon={<AlertTriangle className="size-3.5" />}
            label="Warnings"
            value={formatNumber(warningCount)}
            sub="attention needed"
            tone="warning"
          />
          <StatCard
            icon={<XCircle className="size-3.5" />}
            label="Errors"
            value={formatNumber(errorCount)}
            sub="failures"
            tone="error"
          />
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search event message..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-9 w-[150px] bg-background text-xs">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All categories</SelectItem>
            <SelectItem value="auth">Auth</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="transaction">Transaction</SelectItem>
            <SelectItem value="device">Device</SelectItem>
            <SelectItem value="webhook">Webhook</SelectItem>
            <SelectItem value="api_key">API Key</SelectItem>
            <SelectItem value="payment_intent">Payment Intent</SelectItem>
            <SelectItem value="system">System</SelectItem>
          </SelectContent>
        </Select>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All severities</SelectItem>
            <SelectItem value="info">Info</SelectItem>
            <SelectItem value="success">Success</SelectItem>
            <SelectItem value="warning">Warning</SelectItem>
            <SelectItem value="error">Error</SelectItem>
          </SelectContent>
        </Select>
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="h-9 w-[170px] bg-background text-xs">
            <SelectValue placeholder="Action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All actions</SelectItem>
            {actionOptions.length === 0 ? (
              <SelectItem value="__none__" disabled>
                No actions yet
              </SelectItem>
            ) : (
              actionOptions.map(([act, count]) => (
                <SelectItem key={act} value={act}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-mono">{act}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatNumber(count)}
                    </span>
                  </span>
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        <Select value={targetType} onValueChange={setTargetType}>
          <SelectTrigger className="h-9 w-[150px] bg-background text-xs">
            <SelectValue placeholder="Target type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All target types</SelectItem>
            <SelectItem value="transaction">Transaction</SelectItem>
            <SelectItem value="device">Device</SelectItem>
            <SelectItem value="payment_intent">Payment intent</SelectItem>
            <SelectItem value="api_key">API key</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={load} disabled={loading}>
          Apply
        </Button>
        {activeFilterCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-9 text-muted-foreground hover:text-foreground"
            title="Clear all filters"
          >
            <X className="size-3.5" />
            Clear
          </Button>
        )}
        {activeFilterCount > 0 && (
          <Badge
            variant="outline"
            className="border-info/30 bg-info/10 text-info"
          >
            <Filter className="size-3" />
            {activeFilterCount}{" "}
            {activeFilterCount === 1 ? "filter" : "filters"}
          </Badge>
        )}
      </div>

      {/* Timeline / loading / empty */}
      {showTimelineShimmer ? (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="space-y-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="flex items-start gap-4 px-2 py-2.5"
              >
                <div className="mt-1.5 size-2.5 flex-shrink-0 animate-shimmer rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/2 animate-shimmer rounded bg-secondary/60" />
                  <div className="h-2.5 w-1/4 animate-shimmer rounded bg-secondary/40" />
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <div className="h-2.5 w-20 animate-shimmer rounded bg-secondary/40" />
                  <div className="h-2.5 w-16 animate-shimmer rounded bg-secondary/40" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : showEmpty ? (
        <EmptyState
          icon={History}
          title="No audit events yet"
          description="Events will appear here as admin and system actions occur — logins, 2FA verifications, transaction status changes, device pairings, and more."
          tone="info"
        />
      ) : (
        <div className="gradient-border-card rounded-lg border border-border bg-card p-4">
          <div className="max-h-[calc(100vh-440px)] overflow-y-auto scrollbar-thin pr-2">
            <ol className="relative space-y-1">
              {/* Vertical timeline line */}
              <div
                className="absolute bottom-2 left-[5px] top-2 w-px bg-border"
                aria-hidden
              />
              {rows.map((row, i) => {
                const catStyle =
                  CATEGORY_STYLES[row.category] ?? FALLBACK_CATEGORY;
                const sevDot =
                  SEVERITY_DOT[row.severity] ?? FALLBACK_SEVERITY_DOT;
                const isOpen = !!expanded[row.id];
                const hasDetail = row.detail != null;
                const hasTarget =
                  !!row.targetType && !!row.targetId;
                return (
                  <motion.li
                    key={row.id}
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(i * 0.02, 0.3),
                    }}
                    role="button"
                    tabIndex={0}
                    onClick={() => openDetail(row.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDetail(row.id);
                      }
                    }}
                    className="row-hover-gradient relative flex cursor-pointer gap-4 rounded-md px-2 py-2.5 transition-colors hover:bg-secondary/30 focus-visible:bg-secondary/30 focus-visible:outline-none"
                    title="Open event detail"
                  >
                    {/* Severity-colored dot on the timeline */}
                    <div className="relative z-10 mt-1.5 flex-shrink-0">
                      <span
                        className={`block size-2.5 rounded-full ring-2 ring-card ${sevDot}`}
                      />
                    </div>

                    {/* Middle: message + action + badges */}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{row.message}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="text-mono uppercase tracking-wide">
                          {row.action}
                        </span>
                        <Badge
                          variant="outline"
                          className={`px-1.5 py-0 text-[10px] ${catStyle.class}`}
                        >
                          {catStyle.label}
                        </Badge>
                        {hasTarget && (
                          <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary px-1.5 py-0 text-[10px] text-mono text-muted-foreground">
                            → {row.targetType}:{row.targetId!.slice(0, 8)}
                          </span>
                        )}
                      </div>
                      {hasDetail && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpanded((p) => ({
                                ...p,
                                [row.id]: !p[row.id],
                              }));
                            }}
                            className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                            aria-expanded={isOpen}
                          >
                            <ChevronDown
                              className={`size-3 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                            {isOpen ? "Hide quick view" : "Quick view"}
                          </button>
                          {isOpen && (
                            <pre
                              onClick={(e) => e.stopPropagation()}
                              className="mt-1.5 max-h-64 overflow-auto scrollbar-thin rounded bg-secondary/40 p-2 text-mono text-[10px] text-muted-foreground"
                            >
                              {JSON.stringify(row.detail, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Right: time + actor + ip */}
                    <div className="flex flex-col items-end gap-1 text-right text-[10px] text-muted-foreground">
                      <span
                        className="text-mono"
                        title={formatDateTime(row.createdAt)}
                      >
                        {timeAgo(row.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="size-3" />
                        {row.actorId || "system"}
                      </span>
                      {row.ipAddress && (
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" />
                          {row.ipAddress}
                        </span>
                      )}
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        </div>
      )}

      {/* Footer */}
      {rows.length > 0 && (
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>
            Showing {rows.length} of {formatNumber(total)} events
          </span>
          <span className="flex items-center gap-1">
            <Activity className="size-3" />
            Auto-refreshes every 30s · capped at 100 visible rows · click a row
            for full detail
          </span>
        </div>
      )}

      {/* Detail sheet */}
      <AuditEventDetailSheet
        eventId={detailEventId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
}

/* ---------- StatCard (same pattern as payment-intents-view) ---------- */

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
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-inner-glow">
      <div
        className={`flex items-center gap-1.5 text-[10px] uppercase tracking-wider ${toneClass}`}
      >
        {icon}
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold text-mono text-foreground">
        {value}
      </div>
      <div className="mt-0.5 text-[10px] text-muted-foreground">{sub}</div>
    </div>
  );
}
