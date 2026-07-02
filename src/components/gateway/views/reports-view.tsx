"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileBarChart,
  FileJson,
  FileSpreadsheet,
  FileText,
  Hash,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
  X,
  Plus,
  Search,
  FileDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CardSkeleton, EmptyState } from "../primitives";
import {
  formatBytes,
  formatDateTime,
  formatNumber,
  timeAgo,
} from "@/lib/format";

/* ============================================================
   Types
   ============================================================ */

type ReportType =
  | "daily_summary"
  | "weekly_summary"
  | "monthly_summary"
  | "transaction_export"
  | "audit_export"
  | "custom";

type ReportStatus = "PENDING" | "GENERATING" | "READY" | "FAILED" | "EXPIRED";
type ReportFormat = "json" | "csv";
type ReportFrequency = "once" | "daily" | "weekly" | "monthly";

interface ReportFilters {
  dateRange?: "24h" | "7d" | "30d" | string;
  platform?: string;
  status?: string;
  category?: string;
  severity?: string;
  from?: string;
  to?: string;
}

interface ReportRow {
  id: string;
  name: string;
  type: ReportType;
  format: ReportFormat;
  status: ReportStatus;
  frequency: ReportFrequency;
  filters: ReportFilters | null;
  fileUrl: string | null;
  fileSizeBytes: number | null;
  rowCount: number | null;
  generatedAt: string | null;
  expiresAt: string | null;
  scheduledFor: string | null;
  sentToTelegram: boolean;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

interface NewReportPreset {
  type: ReportType;
  format: ReportFormat;
  filters?: ReportFilters;
}

/* ============================================================
   Style maps
   ============================================================ */

const TYPE_META: Record<
  ReportType,
  { label: string; short: string; class: string; icon: React.ComponentType<{ className?: string }> }
> = {
  daily_summary: {
    label: "Daily Summary",
    short: "Daily",
    class: "border-info/30 bg-info/10 text-info",
    icon: FileBarChart,
  },
  weekly_summary: {
    label: "Weekly Summary",
    short: "Weekly",
    class: "border-info/30 bg-info/10 text-info",
    icon: FileBarChart,
  },
  monthly_summary: {
    label: "Monthly Summary",
    short: "Monthly",
    class: "border-info/30 bg-info/10 text-info",
    icon: FileBarChart,
  },
  transaction_export: {
    label: "Transaction Export",
    short: "Txn Export",
    class: "border-bkash/30 bg-bkash/10 text-bkash",
    icon: FileSpreadsheet,
  },
  audit_export: {
    label: "Audit Export",
    short: "Audit Export",
    class: "border-foreground/20 bg-secondary text-foreground",
    icon: FileJson,
  },
  custom: {
    label: "Custom",
    short: "Custom",
    class: "border-warning/30 bg-warning/10 text-warning",
    icon: FileText,
  },
};

const STATUS_META: Record<
  ReportStatus,
  { label: string; class: string; dot: string }
> = {
  PENDING: {
    label: "Pending",
    class: "border-warning/30 bg-warning/10 text-warning",
    dot: "bg-warning",
  },
  GENERATING: {
    label: "Generating",
    class: "border-info/30 bg-info/10 text-info",
    dot: "bg-info",
  },
  READY: {
    label: "Ready",
    class: "border-success/30 bg-success/10 text-success",
    dot: "bg-success",
  },
  FAILED: {
    label: "Failed",
    class: "border-error/30 bg-error/10 text-error",
    dot: "bg-error",
  },
  EXPIRED: {
    label: "Expired",
    class: "border-border bg-secondary text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

const FREQUENCY_META: Record<
  ReportFrequency,
  { label: string; class: string }
> = {
  once: {
    label: "Once",
    class: "border-border bg-secondary text-muted-foreground",
  },
  daily: {
    label: "Daily",
    class: "border-info/30 bg-info/10 text-info",
  },
  weekly: {
    label: "Weekly",
    class: "border-info/30 bg-info/10 text-info",
  },
  monthly: {
    label: "Monthly",
    class: "border-info/30 bg-info/10 text-info",
  },
};

const FORMAT_META: Record<ReportFormat, { label: string; class: string; icon: React.ComponentType<{ className?: string }> }> = {
  json: {
    label: "JSON",
    class: "border-foreground/20 bg-secondary text-foreground",
    icon: FileJson,
  },
  csv: {
    label: "CSV",
    class: "border-success/30 bg-success/10 text-success",
    icon: FileSpreadsheet,
  },
};

/* ============================================================
   Component
   ============================================================ */

export function ReportsView() {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [q, setQ] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<NewReportPreset | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New Report dialog form state
  const [fName, setFName] = useState("");
  const [fType, setFType] = useState<ReportType>("daily_summary");
  const [fFormat, setFFormat] = useState<ReportFormat>("json");
  const [fFrequency, setFFrequency] = useState<ReportFrequency>("once");
  const [fDateRange, setFDateRange] = useState<"24h" | "7d" | "30d">("24h");
  const [fPlatform, setFPlatform] = useState("ALL");
  const [fStatus, setFStatus] = useState("ALL");
  const [fCategory, setFCategory] = useState("ALL");
  const [fSeverity, setFSeverity] = useState("ALL");
  const [fSendTelegram, setFSendTelegram] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (typeFilter !== "ALL") params.set("type", typeFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (q) params.set("q", q);
      params.set("limit", "100");
      const res = await fetch(`/api/reports?${params}`, { cache: "no-store" });
      if (!res.ok) {
        toast.error("Failed to load reports.");
        return;
      }
      const json = await res.json();
      setRows(json.rows || []);
      setTotal(json.total || 0);
      setHasLoaded(true);
    } catch {
      toast.error("Network error loading reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [typeFilter, statusFilter, q]);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-refresh every 15s — picks up status changes (GENERATING → READY) and
  // scheduled reports that have run.
  useEffect(() => {
    const id = setInterval(() => {
      load();
    }, 15_000);
    return () => clearInterval(id);
  }, [load]);

  /* ---------- Actions ---------- */
  // NOTE: openCreate must be declared BEFORE the deep-link useEffect below
  // to avoid a temporal-dead-zone "Cannot access 'openCreate' before
  // initialization" ReferenceError.
  const openCreate = useCallback((preset?: NewReportPreset) => {
    if (preset) {
      setCreatePreset(preset);
      setFType(preset.type);
      setFFormat(preset.format);
      if (preset.filters?.dateRange) setFDateRange(preset.filters.dateRange as "24h" | "7d" | "30d");
      if (preset.filters?.platform) setFPlatform(preset.filters.platform);
      if (preset.filters?.status) setFStatus(preset.filters.status);
      if (preset.filters?.category) setFCategory(preset.filters.category);
      if (preset.filters?.severity) setFSeverity(preset.filters.severity);
      // Smart default name based on preset type
      setFName(defaultNameForType(preset.type));
    } else {
      setCreatePreset(null);
      setFType("daily_summary");
      setFFormat("json");
      setFFrequency("once");
      setFDateRange("24h");
      setFPlatform("ALL");
      setFStatus("ALL");
      setFCategory("ALL");
      setFSeverity("ALL");
      setFSendTelegram(false);
      setFName("");
    }
    setCreateOpen(true);
  }, []);

  // Listen for deep-link open requests from other views (transactions / audit /
  // webhooks "Schedule export" buttons). Pre-fills the New Report dialog with
  // the supplied type + filters.
  useEffect(() => {
    function handler(e: Event) {
      const detail = (e as CustomEvent<NewReportPreset>).detail;
      if (!detail) return;
      openCreate(detail);
    }
    window.addEventListener("gw:open-report-dialog", handler);
    return () => window.removeEventListener("gw:open-report-dialog", handler);
  }, [openCreate]);

  /* ---------- Stats strip ---------- */
  const stats = useMemo(() => {
    const ready = rows.filter((r) => r.status === "READY").length;
    const scheduled = rows.filter(
      (r) => r.frequency !== "once" && r.scheduledFor,
    ).length;
    const sent = rows.filter((r) => r.sentToTelegram).length;
    return { total, ready, scheduled, sent };
  }, [rows, total]);

  const scheduledRows = useMemo(
    () =>
      rows
        .filter((r) => r.frequency !== "once" && r.scheduledFor)
        .sort(
          (a, b) =>
            new Date(a.scheduledFor!).getTime() -
            new Date(b.scheduledFor!).getTime(),
        ),
    [rows],
  );

  const closeCreate = useCallback(() => {
    setCreateOpen(false);
    setCreatePreset(null);
  }, []);

  const submitCreate = useCallback(async () => {
    const name = fName.trim();
    if (!name) {
      toast.error("Name is required.");
      return;
    }
    setCreating(true);
    try {
      const filters: ReportFilters = { dateRange: fDateRange };
      if (fType === "transaction_export") {
        filters.platform = fPlatform;
        filters.status = fStatus;
      } else if (fType === "audit_export") {
        filters.category = fCategory;
        filters.severity = fSeverity;
      }
      const body = {
        name,
        type: fType,
        format: fFormat,
        frequency: fFrequency,
        filters,
        sendToTelegram: fSendTelegram,
      };
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to create report.");
        return;
      }
      toast.success(
        fFrequency === "once"
          ? "Report generated."
          : "Report scheduled.",
      );
      closeCreate();
      load();
    } catch {
      toast.error("Network error creating report.");
    } finally {
      setCreating(false);
    }
  }, [
    fName,
    fType,
    fFormat,
    fFrequency,
    fDateRange,
    fPlatform,
    fStatus,
    fCategory,
    fSeverity,
    fSendTelegram,
    closeCreate,
    load,
  ]);

  const regenerate = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        const res = await fetch("/api/reports/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reportId: id }),
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Generation failed.");
          return;
        }
        toast.success("Report regenerated.");
        load();
      } catch {
        toast.error("Network error regenerating report.");
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const sendTelegram = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        const res = await fetch(`/api/reports/${id}/send-telegram`, {
          method: "POST",
        });
        const json = await res.json();
        if (!res.ok) {
          toast.error(json.error || "Telegram delivery failed.");
          return;
        }
        toast.success("Sent to Telegram.");
        load();
      } catch {
        toast.error("Network error sending to Telegram.");
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const download = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/reports/${id}/download`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Download failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `report-${id.slice(0, 8)}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Download started.");
    } catch {
      toast.error("Network error downloading report.");
    }
  }, []);

  const deleteReport = useCallback(async () => {
    if (!deleteId) return;
    setBusyId(deleteId);
    const id = deleteId;
    setDeleteId(null);
    try {
      const res = await fetch(`/api/reports/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Delete failed.");
        return;
      }
      toast.success("Report deleted.");
      load();
    } catch {
      toast.error("Network error deleting report.");
    } finally {
      setBusyId(null);
    }
  }, [deleteId, load]);

  /* ---------- Preview row count ---------- */
  const previewRows = useMemo(() => {
    // Rough estimate based on type + filters for the new-report dialog
    const now = Date.now();
    const rangeMs =
      fDateRange === "24h"
        ? 24 * 60 * 60 * 1000
        : fDateRange === "7d"
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;
    void now;
    void rangeMs;
    if (fType === "transaction_export" || fType === "audit_export") {
      return "Filtered rows from the matching table";
    }
    return "Aggregated metrics + breakdowns (1 row)";
  }, [fType, fDateRange]);

  /* ---------- Render ---------- */
  const showStatSkeletons = !hasLoaded && loading;
  const showTableShimmer = loading && rows.length === 0;
  const showEmpty = hasLoaded && !loading && rows.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">
            Reports & Exports
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Generate digest reports on demand or on a recurring schedule, and
            download filtered exports of transactions and audit events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
            {refreshing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh
          </Button>
          <Button size="sm" onClick={() => openCreate()}>
            <Plus className="size-3.5" />
            New report
          </Button>
        </div>
      </div>

      {/* Stats strip */}
      {showStatSkeletons ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={<FileText className="size-3.5" />}
            label="Total reports"
            value={formatNumber(stats.total)}
            sub="all-time"
            tone="info"
          />
          <StatCard
            icon={<CheckCircle2 className="size-3.5" />}
            label="Ready to download"
            value={formatNumber(stats.ready)}
            sub="file generated"
            tone="success"
          />
          <StatCard
            icon={<CalendarClock className="size-3.5" />}
            label="Scheduled"
            value={formatNumber(stats.scheduled)}
            sub="recurring reports"
            tone="warning"
          />
          <StatCard
            icon={<Send className="size-3.5" />}
            label="Sent to Telegram"
            value={formatNumber(stats.sent)}
            sub="delivered digests"
            tone="info"
          />
        </div>
      )}

      {/* Scheduled reports panel (only when there are recurring reports) */}
      {scheduledRows.length > 0 && (
        <div className="gradient-border-card rounded-lg border border-border bg-card p-4 shadow-inner-glow">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="size-4 text-info" />
              <h3 className="text-sm font-medium text-foreground">
                Scheduled reports
              </h3>
              <Badge
                variant="outline"
                className="border-info/30 bg-info/10 text-info"
              >
                {scheduledRows.length}
              </Badge>
            </div>
            <span className="text-[10px] text-muted-foreground">
              Next run times — auto-refreshes every 15s
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {scheduledRows.slice(0, 6).map((r) => {
              const typeMeta = TYPE_META[r.type] ?? TYPE_META.custom;
              const freqMeta = FREQUENCY_META[r.frequency] ?? FREQUENCY_META.once;
              return (
                <div
                  key={r.id}
                  className="row-hover-accent flex items-center gap-3 rounded-md border border-border bg-background/40 p-2.5"
                >
                  <div className="flex size-8 items-center justify-center rounded-md bg-secondary text-info">
                    <typeMeta.icon className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">
                      {r.name}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      <span className="text-mono">{typeMeta.short}</span>
                      <span className="mx-1">·</span>
                      <Badge
                        variant="outline"
                        className={`px-1 py-0 text-[9px] ${freqMeta.class}`}
                      >
                        {freqMeta.label}
                      </Badge>
                      <span className="mx-1">·</span>
                      <span className="text-mono" title={r.scheduledFor ? formatDateTime(r.scheduledFor) : ""}>
                        {r.scheduledFor ? timeAgo(r.scheduledFor) : "—"}
                      </span>
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-foreground"
                    onClick={() => regenerate(r.id)}
                    disabled={busyId === r.id}
                    title="Regenerate now"
                  >
                    {busyId === r.id ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3" />
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search report name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 w-[170px] bg-background text-xs">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            <SelectItem value="daily_summary">Daily summary</SelectItem>
            <SelectItem value="weekly_summary">Weekly summary</SelectItem>
            <SelectItem value="monthly_summary">Monthly summary</SelectItem>
            <SelectItem value="transaction_export">Transaction export</SelectItem>
            <SelectItem value="audit_export">Audit export</SelectItem>
            <SelectItem value="custom">Custom</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[150px] bg-background text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="GENERATING">Generating</SelectItem>
            <SelectItem value="READY">Ready</SelectItem>
            <SelectItem value="FAILED">Failed</SelectItem>
            <SelectItem value="EXPIRED">Expired</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={load} disabled={refreshing}>
          Apply
        </Button>
        {(typeFilter !== "ALL" || statusFilter !== "ALL" || q) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTypeFilter("ALL");
              setStatusFilter("ALL");
              setQ("");
            }}
            className="h-9 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
            Clear
          </Button>
        )}
      </div>

      {/* Reports table */}
      {showTableShimmer ? (
        <div className="gradient-border-card overflow-hidden rounded-lg border border-border bg-card">
          <div className="max-h-[calc(100vh-440px)] overflow-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
                <TableRow className="border-border hover:bg-transparent">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <TableHead
                      key={i}
                      className="text-[10px] uppercase tracking-wider text-muted-foreground"
                    >
                      <div className="h-3 w-16 animate-shimmer rounded bg-secondary/60" />
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="border-border">
                    {Array.from({ length: 8 }).map((_, j) => (
                      <TableCell key={j}>
                        <div className="h-4 w-full animate-shimmer rounded bg-secondary/60" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : showEmpty ? (
        <EmptyState
          icon={FileText}
          title="No reports yet"
          description="Generate a one-time digest or schedule a recurring report to surface gateway stats and exports."
          action={
            <Button size="sm" onClick={() => openCreate()}>
              <Plus className="size-3.5" />
              New report
            </Button>
          }
        />
      ) : (
        <div className="gradient-border-card overflow-hidden rounded-lg border border-border bg-card shadow-inner-glow">
          <div className="max-h-[calc(100vh-440px)] overflow-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Name
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Type
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Format
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Status
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Frequency
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Created
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Size
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Rows
                  </TableHead>
                  <TableHead className="w-10"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => {
                  const typeMeta = TYPE_META[r.type] ?? TYPE_META.custom;
                  const statusMeta = STATUS_META[r.status] ?? STATUS_META.PENDING;
                  const freqMeta = FREQUENCY_META[r.frequency] ?? FREQUENCY_METADATA_FALLBACK;
                  const formatMeta = FORMAT_META[r.format] ?? FORMAT_META.json;
                  const TypeIcon = typeMeta.icon;
                  const FormatIcon = formatMeta.icon;
                  return (
                    <motion.tr
                      key={r.id}
                      initial={{ opacity: 0, y: -2 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: Math.min(i * 0.05, 0.4),
                      }}
                      className="row-hover-accent premium-table-row border-t border-border"
                    >
                      <TableCell className="py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                            <TypeIcon className="size-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-foreground">
                              {r.name}
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">
                              {r.sentToTelegram && (
                                <span className="mr-1 inline-flex items-center gap-0.5 text-info">
                                  <Send className="size-2.5" />
                                  Telegram
                                </span>
                              )}
                              {r.scheduledFor && (
                                <span className="text-mono" title={formatDateTime(r.scheduledFor)}>
                                  next {timeAgo(r.scheduledFor)}
                                </span>
                              )}
                              {r.errorMessage && (
                                <span
                                  className="ml-1 inline-flex items-center gap-0.5 text-error"
                                  title={r.errorMessage}
                                >
                                  <AlertCircle className="size-2.5" />
                                  error
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${typeMeta.class}`}
                        >
                          {typeMeta.short}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`gap-1 text-[10px] ${formatMeta.class}`}
                        >
                          <FormatIcon className="size-2.5" />
                          {formatMeta.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`gap-1 text-[10px] ${statusMeta.class}`}
                        >
                          {r.status === "GENERATING" ? (
                            <Loader2 className="size-2.5 animate-spin" />
                          ) : r.status === "READY" ? (
                            <CheckCircle2 className="size-2.5" />
                          ) : r.status === "FAILED" ? (
                            <XCircle className="size-2.5" />
                          ) : r.status === "EXPIRED" ? (
                            <Clock className="size-2.5" />
                          ) : (
                            <span className={`size-1.5 rounded-full ${statusMeta.dot}`} />
                          )}
                          {statusMeta.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${freqMeta.class}`}
                        >
                          {freqMeta.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span
                          className="text-mono text-[10px] text-muted-foreground"
                          title={formatDateTime(r.createdAt)}
                        >
                          {timeAgo(r.createdAt)}
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.fileSizeBytes != null ? (
                          <span className="text-mono text-[10px] text-foreground">
                            {formatBytes(r.fileSizeBytes)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {r.rowCount != null ? (
                          <span className="text-mono text-[10px] text-foreground">
                            {formatNumber(r.rowCount)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-foreground"
                              disabled={busyId === r.id}
                              aria-label="Report actions"
                            >
                              {busyId === r.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <MoreHorizontal className="size-3.5" />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Actions
                            </DropdownMenuLabel>
                            <DropdownMenuItem
                              disabled={r.status !== "READY"}
                              onClick={() => download(r.id)}
                            >
                              <Download className="size-3.5" />
                              Download
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => sendTelegram(r.id)}>
                              <Send className="size-3.5" />
                              Send to Telegram
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => regenerate(r.id)}>
                              <RefreshCw className="size-3.5" />
                              Regenerate
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setDeleteId(r.id)}
                            >
                              <Trash2 className="size-3.5" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </motion.tr>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Footer */}
      {rows.length > 0 && (
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>
            Showing {rows.length} of {formatNumber(total)} reports
          </span>
          <span className="flex items-center gap-1">
            <FileDown className="size-3" />
            Auto-refreshes every 15s · files expire after 7 days
          </span>
        </div>
      )}

      {/* New report dialog */}
      <Dialog open={createOpen} onOpenChange={(o) => !o && closeCreate()}>
        <DialogContent className="max-w-lg gap-0 border-border bg-card p-0">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
              <FileText className="size-4 text-info" />
              {createPreset ? "Schedule export" : "New report"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {createPreset
                ? "Configure a recurring export or one-off download — saved to the Reports & Exports center."
                : "Generate a digest or export on demand, or schedule it to run on a recurring basis."}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto scrollbar-thin px-6 py-4">
            <div className="space-y-4">
              {/* Name */}
              <div className="space-y-1.5">
                <Label className="text-xs">Name</Label>
                <Input
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="e.g. Daily gateway digest"
                  className="h-9 bg-background text-xs"
                  autoFocus
                />
              </div>

              {/* Type */}
              <div className="space-y-1.5">
                <Label className="text-xs">Type</Label>
                <Select
                  value={fType}
                  onValueChange={(v) => setFType(v as ReportType)}
                  disabled={!!createPreset}
                >
                  <SelectTrigger className="h-9 bg-background text-xs">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily_summary">Daily summary</SelectItem>
                    <SelectItem value="weekly_summary">Weekly summary</SelectItem>
                    <SelectItem value="monthly_summary">Monthly summary</SelectItem>
                    <SelectItem value="transaction_export">
                      Transaction export
                    </SelectItem>
                    <SelectItem value="audit_export">Audit export</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Format */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Format</Label>
                  <Select
                    value={fFormat}
                    onValueChange={(v) => setFFormat(v as ReportFormat)}
                  >
                    <SelectTrigger className="h-9 bg-background text-xs">
                      <SelectValue placeholder="Select format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="json">JSON</SelectItem>
                      <SelectItem value="csv">CSV</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Frequency */}
                <div className="space-y-1.5">
                  <Label className="text-xs">Frequency</Label>
                  <Select
                    value={fFrequency}
                    onValueChange={(v) => setFFrequency(v as ReportFrequency)}
                  >
                    <SelectTrigger className="h-9 bg-background text-xs">
                      <SelectValue placeholder="Select frequency" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="once">Once (generate now)</SelectItem>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Conditional filters */}
              {isSummaryType(fType) && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Date range</Label>
                  <Select
                    value={fDateRange}
                    onValueChange={(v) =>
                      setFDateRange(v as "24h" | "7d" | "30d")
                    }
                  >
                    <SelectTrigger className="h-9 bg-background text-xs">
                      <SelectValue placeholder="Select range" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="24h">Last 24 hours</SelectItem>
                      <SelectItem value="7d">Last 7 days</SelectItem>
                      <SelectItem value="30d">Last 30 days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {fType === "transaction_export" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Platform</Label>
                    <Select value={fPlatform} onValueChange={setFPlatform}>
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="All platforms" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All platforms</SelectItem>
                        <SelectItem value="bKash">bKash</SelectItem>
                        <SelectItem value="Nagad">Nagad</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Status</Label>
                    <Select value={fStatus} onValueChange={setFStatus}>
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="All statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All statuses</SelectItem>
                        <SelectItem value="PENDING">Pending</SelectItem>
                        <SelectItem value="VERIFIED">Verified</SelectItem>
                        <SelectItem value="FAILED">Failed</SelectItem>
                        <SelectItem value="DISPUTED">Disputed</SelectItem>
                        <SelectItem value="REFUNDED">Refunded</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label className="text-xs">Date range</Label>
                    <Select
                      value={fDateRange}
                      onValueChange={(v) =>
                        setFDateRange(v as "24h" | "7d" | "30d")
                      }
                    >
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="Select range" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="24h">Last 24 hours</SelectItem>
                        <SelectItem value="7d">Last 7 days</SelectItem>
                        <SelectItem value="30d">Last 30 days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {fType === "audit_export" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Category</Label>
                    <Select value={fCategory} onValueChange={setFCategory}>
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="All categories" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All categories</SelectItem>
                        <SelectItem value="auth">Auth</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="transaction">Transaction</SelectItem>
                        <SelectItem value="device">Device</SelectItem>
                        <SelectItem value="webhook">Webhook</SelectItem>
                        <SelectItem value="api_key">API key</SelectItem>
                        <SelectItem value="payment_intent">Payment intent</SelectItem>
                        <SelectItem value="system">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Severity</Label>
                    <Select value={fSeverity} onValueChange={setFSeverity}>
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="All severities" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All severities</SelectItem>
                        <SelectItem value="info">Info</SelectItem>
                        <SelectItem value="success">Success</SelectItem>
                        <SelectItem value="warning">Warning</SelectItem>
                        <SelectItem value="error">Error</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label className="text-xs">Date range</Label>
                    <Select
                      value={fDateRange}
                      onValueChange={(v) =>
                        setFDateRange(v as "24h" | "7d" | "30d")
                      }
                    >
                      <SelectTrigger className="h-9 bg-background text-xs">
                        <SelectValue placeholder="Select range" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="24h">Last 24 hours</SelectItem>
                        <SelectItem value="7d">Last 7 days</SelectItem>
                        <SelectItem value="30d">Last 30 days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {/* Send to Telegram */}
              <label className="flex cursor-pointer items-center gap-3 rounded-md border border-border bg-background/40 p-3">
                <Checkbox
                  checked={fSendTelegram}
                  onCheckedChange={(v) => setFSendTelegram(v === true)}
                />
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Send className="size-3 text-info" />
                    Send to Telegram after generation
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Delivers a summary message to the admin's Telegram chat.
                  </p>
                </div>
              </label>

              {/* Preview */}
              <div className="rounded-md border border-border bg-background/40 p-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <Hash className="size-3" />
                  Preview
                </div>
                <p className="mt-1 text-xs text-foreground">{previewRows}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {fFrequency === "once"
                    ? "Will be generated immediately on submit."
                    : `Will be scheduled — next run in ~${
                        fFrequency === "daily" ? "24h" : fFrequency === "weekly" ? "7d" : "30d"
                      }.`}
                </p>
              </div>
            </div>
          </div>
          <DialogFooter className="border-t border-border px-6 py-3">
            <Button variant="ghost" size="sm" onClick={closeCreate}>
              Cancel
            </Button>
            <Button size="sm" onClick={submitCreate} disabled={creating}>
              {creating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : fFrequency === "once" ? (
                <FileDown className="size-3.5" />
              ) : (
                <CalendarClock className="size-3.5" />
              )}
              {fFrequency === "once" ? "Generate now" : "Schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this report?</AlertDialogTitle>
            <AlertDialogDescription>
              The report file and its database record will be removed. This
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={deleteReport}
            >
              <Trash2 className="size-3.5" />
              Delete report
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ============================================================
   StatCard (mirrors audit-log-view StatCard)
   ============================================================ */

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

/* ============================================================
   Helpers
   ============================================================ */

const FREQUENCY_METADATA_FALLBACK = FREQUENCY_META.once;

function isSummaryType(t: ReportType): boolean {
  return (
    t === "daily_summary" ||
    t === "weekly_summary" ||
    t === "monthly_summary" ||
    t === "custom"
  );
}

function defaultNameForType(t: ReportType): string {
  const dateLabel = new Date().toISOString().slice(0, 10);
  switch (t) {
    case "daily_summary":
      return `Daily digest — ${dateLabel}`;
    case "weekly_summary":
      return `Weekly digest — week of ${dateLabel}`;
    case "monthly_summary":
      return `Monthly digest — ${dateLabel.slice(0, 7)}`;
    case "transaction_export":
      return `Transaction export — ${dateLabel}`;
    case "audit_export":
      return `Audit log export — ${dateLabel}`;
    case "custom":
    default:
      return `Custom report — ${dateLabel}`;
  }
}
