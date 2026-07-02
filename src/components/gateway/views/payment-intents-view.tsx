"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  Timer,
  TrendingUp,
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
import { PlatformPill, EmptyState } from "../primitives";
import { formatBDT, formatDateTime, formatNumber, formatCountdown } from "@/lib/format";
import { PaymentIntentDetailSheet } from "../payment-intent-detail-sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PieChart, Pie, Cell, ResponsiveContainer as PieResponsiveContainer } from "recharts";

interface PaymentIntentRow {
  id: string;
  merchantRef: string | null;
  platform: "bKash" | "Nagad";
  grossAmount: number;
  cashoutCharge: number;
  netAmount: number;
  status: "PENDING" | "VERIFIED" | "EXPIRED" | "CANCELLED";
  instructions: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  merchantApiKey: { label: string; keyPreview: string } | null;
}

interface Stats {
  [key: string]: { count: number; grossAmount: number; netAmount: number };
}

interface ChartPoint {
  date: string;
  iso: string;
  pending: number;
  verified: number;
  expired: number;
  cancelled: number;
  total: number;
  volume: number;
}

export function PaymentIntentsView() {
  const [rows, setRows] = useState<PaymentIntentRow[]>([]);
  const [stats, setStats] = useState<Stats>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [status, setStatus] = useState("ALL");
  const [platform, setPlatform] = useState("ALL");
  const [q, setQ] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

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
      const res = await fetch(`/api/payment-intents?${params}`, { cache: "no-store" });
      const json = await res.json();
      setRows(json.rows || []);
      setStats(json.stats || {});
      setTotal(json.total || 0);
    } catch {
      toast.error("Failed to load payment intents.");
    } finally {
      setLoading(false);
    }
  }, [status, platform, q]);

  const loadChart = useCallback(async () => {
    setChartLoading(true);
    try {
      const res = await fetch("/api/payment-intents/chart", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setChartData(json.series || []);
      }
    } catch {
      /* ignore chart errors */
    } finally {
      setChartLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    loadChart();
    // auto-refresh every 20s to surface fresh intents + expire stale ones
    const id = setInterval(() => {
      load();
      loadChart();
    }, 20000);
    return () => clearInterval(id);
  }, [load, loadChart]);

  // Deep-link handler: opens the detail sheet for a specific intent
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail) {
        setDetailId(detail);
        setDetailOpen(true);
      }
    };
    window.addEventListener("gw:open-intent-detail", handler);
    return () => window.removeEventListener("gw:open-intent-detail", handler);
  }, []);

  const pending = stats.PENDING?.count || 0;
  const verified = stats.VERIFIED?.count || 0;
  const expired = stats.EXPIRED?.count || 0;
  const cancelled = stats.CANCELLED?.count || 0;
  const verifiedVolume = stats.VERIFIED?.netAmount || 0;

  // Platform breakdown for donut chart
  const platformBreakdown = useMemo(() => {
    const bkash = rows.filter((r) => r.platform === "bKash").length;
    const nagad = rows.filter((r) => r.platform === "Nagad").length;
    return [
      { name: "bKash", value: bkash, color: "#E2136E" },
      { name: "Nagad", value: nagad, color: "#F37021" },
    ].filter((d) => d.value > 0);
  }, [rows]);

  // Helper: compute "Expires in" countdown for PENDING intents
  function getExpiresIn(expiresAt: string): string | null {
    const now = Date.now();
    const exp = new Date(expiresAt).getTime();
    const diff = exp - now;
    if (diff <= 0) return null;
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">Payment intents</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Merchant-created payment intents created via the public API. Stale PENDING intents auto-expire after 30 minutes.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          Refresh
        </Button>
      </div>

      {/* Stat strip + platform donut */}
      <div className="flex gap-3">
        <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={<Clock className="size-3.5" />}
            label="Pending"
            value={pending.toString()}
            sub="awaiting capture"
            tone="warning"
          />
          <StatCard
            icon={<CheckCircle2 className="size-3.5" />}
            label="Verified"
            value={verified.toString()}
            sub={`৳ ${formatBDT(verifiedVolume).replace("৳ ", "")} net`}
            tone="success"
          />
          <StatCard
            icon={<XCircle className="size-3.5" />}
            label="Expired"
            value={expired.toString()}
            sub="past 30-min window"
            tone="error"
          />
          <StatCard
            icon={<Receipt className="size-3.5" />}
            label="Cancelled"
            value={cancelled.toString()}
            sub="manually cancelled"
            tone="info"
          />
        </div>
        {/* Platform breakdown mini donut */}
        {platformBreakdown.length > 0 && (
          <div className="hidden w-[120px] shrink-0 rounded-lg border border-border bg-card p-3 shadow-inner-glow sm:block">
            <p className="mb-1 text-[9px] uppercase tracking-wider text-muted-foreground">Platforms</p>
            <div className="h-[70px]">
              <PieResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={platformBreakdown}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={18}
                    outerRadius={30}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {platformBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </PieResponsiveContainer>
            </div>
            <div className="mt-1 flex flex-col gap-0.5">
              {platformBreakdown.map((d) => (
                <div key={d.name} className="flex items-center gap-1.5 text-[9px]">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-muted-foreground">{d.name}</span>
                  <span className="ml-auto font-medium text-foreground">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 7-day volume chart */}
      <div className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <TrendingUp className="size-4 text-info" />
              7-day intent volume
            </h3>
            <p className="text-xs text-muted-foreground">
              Daily intent counts by outcome · gross volume overlay
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-sm bg-success" />
              <span className="text-muted-foreground">Verified</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-sm bg-warning" />
              <span className="text-muted-foreground">Pending</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-sm bg-error" />
              <span className="text-muted-foreground">Expired</span>
            </span>
          </div>
        </div>
        {chartLoading && chartData.length === 0 ? (
          <div className="h-[260px] w-full animate-shimmer rounded" />
        ) : chartData.length === 0 ? (
          <div className="flex h-[260px] items-center justify-center text-xs text-muted-foreground">
            No intent data in the last 7 days.
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                barCategoryGap="22%"
                stackOffset="sign"
              >
                <CartesianGrid stroke="#222222" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="#404040"
                  tick={{ fill: "#888888", fontSize: 11, fontFamily: "var(--font-geist-mono)" }}
                  tickLine={false}
                  axisLine={{ stroke: "#222222" }}
                />
                <YAxis
                  stroke="#404040"
                  tick={{ fill: "#888888", fontSize: 11, fontFamily: "var(--font-geist-mono)" }}
                  tickLine={false}
                  axisLine={{ stroke: "#222222" }}
                  allowDecimals={false}
                  width={28}
                />
                <Tooltip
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
                <Legend
                  wrapperStyle={{ fontSize: 11, color: "#888888" }}
                  iconType="square"
                  iconSize={8}
                />
                <Bar dataKey="verified" stackId="a" fill="#22C55E" radius={[0, 0, 0, 0]} />
                <Bar dataKey="pending" stackId="a" fill="#EAB308" />
                <Bar dataKey="expired" stackId="a" fill="#EF4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search merchant ref..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
            onKeyDown={(e) => e.key === "Enter" && load()}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-[140px] bg-background text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="VERIFIED">Verified</SelectItem>
            <SelectItem value="EXPIRED">Expired</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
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
      </div>

      {/* Table */}
      <div className="gradient-border-card overflow-hidden rounded-lg border border-border bg-card">
        <div className="max-h-[calc(100vh-380px)] overflow-auto scrollbar-thin">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Created</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Platform</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Merchant ref</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-muted-foreground">Gross</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-muted-foreground">Fee</TableHead>
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-muted-foreground">Net</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Key</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">Expires</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && rows.length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="border-border">
                    {Array.from({ length: 9 }).map((_, j) => (
                      <TableCell key={j}>
                        <div className="h-4 w-full animate-shimmer rounded bg-secondary/60" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow className="border-border">
                  <TableCell colSpan={9} className="py-12">
                    <EmptyState
                      icon={Receipt}
                      title="No payment intents yet"
                      description={
                        <>
                          Intents appear here when merchants call{" "}
                          <code className="rounded bg-secondary px-1 py-0.5 text-mono text-[10px]">
                            POST /api/v1/payments/create
                          </code>
                          . Generate an API key and post a request to seed one.
                        </>
                      }
                      tone="info"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, i) => {
                  const expiresAt = new Date(row.expiresAt);
                  const isExpired = expiresAt < new Date() && row.status === "PENDING";
                  const expiresInStr = row.status === "PENDING" && !isExpired ? getExpiresIn(row.expiresAt) : null;
                  return (
                    <motion.tr
                      key={row.id}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(i * 0.02, 0.3) }}
                      onClick={() => openDetail(row.id)}
                      className="row-hover-accent row-hover-gradient cursor-pointer border-t border-border text-xs transition-colors hover:bg-secondary/40"
                    >
                      <TableCell className="text-mono text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                      <TableCell><PlatformPill platform={row.platform} /></TableCell>
                      <TableCell className="text-mono">
                        {row.merchantRef || <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right text-mono">{formatBDT(row.grossAmount)}</TableCell>
                      <TableCell className="text-right text-mono text-muted-foreground">{formatBDT(row.cashoutCharge)}</TableCell>
                      <TableCell className="text-right text-mono font-medium text-foreground">{formatBDT(row.netAmount)}</TableCell>
                      <TableCell className="text-mono text-[10px] text-muted-foreground">
                        {row.merchantApiKey ? (
                          <span title={row.merchantApiKey.label}>
                            {row.merchantApiKey.label.slice(0, 14)}{row.merchantApiKey.label.length > 14 ? "…" : ""}
                          </span>
                        ) : (
                          <span>—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <IntentStatusBadge status={isExpired ? "EXPIRED" : row.status} />
                      </TableCell>
                      <TableCell className="text-mono text-[10px] text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Timer className="size-3" />
                          {expiresInStr ? (
                            <span className="text-warning">{expiresInStr}</span>
                          ) : (
                            new Date(row.expiresAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
                          )}
                        </div>
                      </TableCell>
                    </motion.tr>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Showing {rows.length} of {total} intents</span>
          <span className="flex items-center gap-1">
            <AlertCircle className="size-3" />
            Auto-refreshes every 20s · stale PENDING auto-expires at 30 min
          </span>
        </div>
      )}

      <PaymentIntentDetailSheet
        intentId={detailId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onIntentUpdated={load}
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

function IntentStatusBadge({ status }: { status: PaymentIntentRow["status"] }) {
  const map: Record<PaymentIntentRow["status"], { class: string; icon: React.ReactNode }> = {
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
      icon: <XCircle className="mr-1 size-3" />,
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
