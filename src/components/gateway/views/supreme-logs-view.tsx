"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ChevronDown,
  Download,
  Filter,
  Globe,
  History,
  Loader2,
  RefreshCw,
  ScrollText,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { formatDateTime, formatNumber, timeAgo } from "@/lib/format";

/* ---------- Types ---------- */

interface LogRow {
  id: string;
  actorType: string;
  actorId: string | null;
  actorLabel: string | null;
  action: string;
  actionCategory: string;
  description: string | null;
  targetTenantId: string | null;
  targetResourceType: string | null;
  targetResourceId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestPath: string | null;
  success: boolean;
  errorMessage: string | null;
  createdAt: string;
}

/* ---------- Style maps ---------- */

const ACTOR_TYPE_STYLES: Record<string, string> = {
  SUPREME_ADMIN: "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]",
  TENANT_ADMIN: "border-info/30 bg-info/10 text-info",
  SYSTEM: "border-muted-foreground/30 bg-secondary text-muted-foreground",
  API_KEY: "border-warning/30 bg-warning/10 text-warning",
  MOBILE_CLIENT: "border-success/30 bg-success/10 text-success",
};

const CATEGORY_STYLES: Record<string, string> = {
  AUTH: "border-info/30 bg-info/10 text-info",
  TENANT_MGMT: "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]",
  TRANSACTION: "border-success/30 bg-success/10 text-success",
  DEVICE: "border-info/30 bg-info/10 text-info",
  API_KEY: "border-warning/30 bg-warning/10 text-warning",
  SYSTEM: "border-muted-foreground/30 bg-secondary text-muted-foreground",
};

/* ---------- Component ---------- */

export function SupremeLogsView() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [actorType, setActorType] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [outcome, setOutcome] = useState("ALL");
  const [dateRange, setDateRange] = useState("30d");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const buildParams = useCallback(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (actorType !== "ALL") params.set("actorType", actorType);
    if (category !== "ALL") params.set("category", category);
    if (outcome !== "ALL") params.set("outcome", outcome);
    const now = new Date();
    if (dateRange === "today") {
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      );
      params.set("from", start.toISOString());
    } else if (dateRange === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      params.set("from", start.toISOString());
    } else if (dateRange === "30d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      params.set("from", start.toISOString());
    }
    params.set("limit", "200");
    return params;
  }, [search, actorType, category, outcome, dateRange]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/supreme/logs?${buildParams()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setRows(json.logs || []);
      setTotal(json.total || 0);
    } catch {
      toast.error("Failed to load access logs.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [buildParams]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(load, 200); // debounce search
    return () => clearTimeout(t);
  }, [load]);

  function refresh() {
    setRefreshing(true);
    load();
  }

  function exportCsv() {
    if (rows.length === 0) return;
    setExporting(true);
    try {
      const cols = [
        "createdAt",
        "actorLabel",
        "actorType",
        "action",
        "actionCategory",
        "targetTenantId",
        "ipAddress",
        "success",
        "description",
        "requestPath",
        "userAgent",
        "errorMessage",
      ];
      const header = cols.join(",");
      const lines = rows.map((r) =>
        cols
          .map((c) => {
            const v = (r as any)[c];
            const s = v == null ? "" : String(v).replace(/"/g, '""');
            return `"${s}"`;
          })
          .join(","),
      );
      const csv = [header, ...lines].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `logicpay-access-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${rows.length} log entries.`);
    } finally {
      setExporting(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setActorType("ALL");
    setCategory("ALL");
    setOutcome("ALL");
    setDateRange("30d");
  }

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (actorType !== "ALL" ? 1 : 0) +
    (category !== "ALL" ? 1 : 0) +
    (outcome !== "ALL" ? 1 : 0) +
    (dateRange !== "30d" ? 1 : 0);

  const showSkeleton = loading && rows.length === 0;
  const showEmpty = !loading && rows.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">
            Access Logs
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Append-only audit trail of every platform action — supreme admin,
            tenant admin, system, API key, and mobile client events.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={rows.length === 0 || exporting}
          >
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
            onClick={refresh}
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search actor / action / IP…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
          />
        </div>
        <Select value={actorType} onValueChange={setActorType}>
          <SelectTrigger className="h-9 w-[160px] bg-background text-xs">
            <SelectValue placeholder="Actor type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All actors</SelectItem>
            <SelectItem value="SUPREME_ADMIN">Supreme</SelectItem>
            <SelectItem value="TENANT_ADMIN">Tenant</SelectItem>
            <SelectItem value="SYSTEM">System</SelectItem>
            <SelectItem value="API_KEY">API Key</SelectItem>
            <SelectItem value="MOBILE_CLIENT">Mobile client</SelectItem>
          </SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-9 w-[180px] bg-background text-xs">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All categories</SelectItem>
            <SelectItem value="AUTH">Auth</SelectItem>
            <SelectItem value="TENANT_MGMT">Tenant Mgmt</SelectItem>
            <SelectItem value="TRANSACTION">Transaction</SelectItem>
            <SelectItem value="DEVICE">Device</SelectItem>
            <SelectItem value="API_KEY">API Key</SelectItem>
            <SelectItem value="SYSTEM">System</SelectItem>
          </SelectContent>
        </Select>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="h-9 w-[130px] bg-background text-xs">
            <SelectValue placeholder="Date range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
          </SelectContent>
        </Select>
        <Select value={outcome} onValueChange={setOutcome}>
          <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
            <SelectValue placeholder="Outcome" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All outcomes</SelectItem>
            <SelectItem value="success">Success</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
          </SelectContent>
        </Select>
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
            className="border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
          >
            <Filter className="size-3" />
            {activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"}
          </Badge>
        )}
      </div>

      {/* Table */}
      {showSkeleton ? (
        <div className="rounded-lg border border-border bg-card p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="skeleton-row mb-2 h-9 w-full rounded"
              style={{ animationDelay: `-${i * 0.2}s` }}
            />
          ))}
        </div>
      ) : showEmpty ? (
        <EmptyState
          icon={ScrollText}
          title="No access log entries match"
          description="Try adjusting your filters or date range. New events will appear here as platform actions occur."
          tone="info"
        />
      ) : (
        <div className="rounded-lg border border-border bg-card shadow-inner-glow">
          <div className="max-h-[calc(100vh-320px)] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead className="text-[10px] uppercase">When</TableHead>
                  <TableHead className="text-[10px] uppercase">Actor</TableHead>
                  <TableHead className="text-[10px] uppercase">
                    Actor Type
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">Action</TableHead>
                  <TableHead className="text-[10px] uppercase">
                    Category
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">
                    Tenant
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">IP</TableHead>
                  <TableHead className="text-[10px] uppercase">Outcome</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const isOpen = !!expanded[row.id];
                  return (
                    <motion.tr
                      key={row.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="row-hover-gradient cursor-pointer border-t border-border/40"
                      onClick={() =>
                        setExpanded((p) => ({ ...p, [row.id]: !p[row.id] }))
                      }
                    >
                      <td className="block py-2.5 text-mono text-[11px] text-muted-foreground">
                        <div
                          className="truncate"
                          title={formatDateTime(row.createdAt)}
                        >
                          {timeAgo(row.createdAt)}
                        </div>
                        <div className="text-[10px] text-muted-foreground/70">
                          {formatDateTime(row.createdAt)}
                        </div>
                      </td>
                      <td className="block py-2.5 text-mono text-[11px] text-foreground">
                        {row.actorLabel || row.actorId || "—"}
                      </td>
                      <td className="block py-2.5">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            ACTOR_TYPE_STYLES[row.actorType] || ""
                          }`}
                        >
                          {row.actorType}
                        </Badge>
                      </td>
                      <td className="block py-2.5 text-mono text-[11px] text-foreground">
                        {row.action}
                      </td>
                      <td className="block py-2.5">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            CATEGORY_STYLES[row.actionCategory] || ""
                          }`}
                        >
                          {row.actionCategory}
                        </Badge>
                      </td>
                      <td className="block py-2.5 text-mono text-[11px] text-muted-foreground">
                        {row.targetTenantId ? (
                          <span title={row.targetTenantId}>
                            {row.targetTenantId.slice(0, 8)}…
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="block py-2.5 text-mono text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="size-3" />
                          {row.ipAddress || "—"}
                        </span>
                      </td>
                      <td className="block py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={
                              row.success
                                ? "border-success/30 bg-success/10 text-success"
                                : "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
                            }
                          >
                            {row.success ? "Success" : "Failed"}
                          </Badge>
                          <ChevronDown
                            className={`size-3 text-muted-foreground transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
                {rows.map((row) => {
                  const isOpen = !!expanded[row.id];
                  if (!isOpen) return null;
                  return (
                    <tr
                      key={`${row.id}-detail`}
                      className="border-t border-border/30 bg-secondary/20"
                    >
                      <td colSpan={8} className="px-4 py-3">
                        <div className="grid gap-3 text-[11px] sm:grid-cols-2">
                          <DetailRow
                            label="Description"
                            value={row.description || "—"}
                          />
                          <DetailRow
                            label="Request path"
                            value={row.requestPath || "—"}
                            mono
                          />
                          <DetailRow
                            label="User agent"
                            value={row.userAgent || "—"}
                            mono
                          />
                          <DetailRow
                            label="Error message"
                            value={row.errorMessage || "—"}
                            error
                          />
                          <DetailRow
                            label="Target resource"
                            value={
                              row.targetResourceType
                                ? `${row.targetResourceType}:${row.targetResourceId || "?"}`
                                : "—"
                            }
                            mono
                          />
                          <DetailRow
                            label="Actor ID"
                            value={row.actorId || "—"}
                            mono
                          />
                        </div>
                      </td>
                    </tr>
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
            Showing {rows.length} of {formatNumber(total)} entries
          </span>
          <span className="flex items-center gap-1">
            <History className="size-3" />
            Auto-refreshes on filter change · click a row to expand detail
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------- Detail row helper ---------- */

function DetailRow({
  label,
  value,
  mono,
  error,
}: {
  label: string;
  value: string;
  mono?: boolean;
  error?: boolean;
}) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-0.5 break-words ${
          mono ? "text-mono" : ""
        } ${error ? "text-[#DC2626]" : "text-foreground"}`}
      >
        {value}
      </div>
    </div>
  );
}
