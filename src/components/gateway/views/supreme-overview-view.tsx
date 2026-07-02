"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Building2,
  DollarSign,
  Loader2,
  RefreshCw,
  ScrollText,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardSkeleton, EmptyState } from "../primitives";
import { AnimatedNumber } from "../animated-number";
import { formatBDT, formatDateTime, formatNumber, timeAgo } from "@/lib/format";

/* ---------- Types ---------- */

interface SupremeStats {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  platformVolume: number;
  activeDevices: number;
  txnsToday: number;
  newTenantsThisWeek: number;
  generatedAt?: string;
}

interface VolumeDay {
  date: string;
  label: string;
  [series: string]: string | number;
}

interface VolumeResponse {
  range: string;
  days: VolumeDay[];
  topTenants: { id: string; name: string; total: number }[];
  otherTotal: number;
}

interface LogRow {
  id: string;
  actorType: string;
  actorLabel: string | null;
  action: string;
  actionCategory: string;
  description: string | null;
  ipAddress: string | null;
  success: boolean;
  createdAt: string;
}

/* ---------- Chart color palette (red-first for supreme) ---------- */
const CHART_COLORS = [
  "#DC2626",
  "#F59E0B",
  "#10B981",
  "#3B82F6",
  "#8B5CF6",
  "#737373",
];

/* ---------- Component ---------- */

export function SupremeOverviewView() {
  const [stats, setStats] = useState<SupremeStats | null>(null);
  const [volume, setVolume] = useState<VolumeResponse | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [statsRes, volRes, logsRes] = await Promise.all([
        fetch("/api/supreme/stats", { cache: "no-store" }),
        fetch("/api/supreme/stats/volume", { cache: "no-store" }),
        fetch("/api/supreme/logs?limit=8", { cache: "no-store" }),
      ]);
      if (statsRes.ok) {
        const s = await statsRes.json();
        setStats(s);
      }
      if (volRes.ok) {
        const v = await volRes.json();
        setVolume(v);
      }
      if (logsRes.ok) {
        const l = await logsRes.json();
        setLogs(l.logs || []);
      }
    } catch {
      /* ignored — views show empty states */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  function refresh() {
    setRefreshing(true);
    load();
  }

  /* ---------- Metrics ---------- */
  const metricCards = stats
    ? [
        {
          label: "Total Tenants",
          value: stats.totalTenants,
          format: formatNumber,
          icon: Building2,
          accent: "#DC2626",
          sub: `${stats.activeTenants} active · ${stats.suspendedTenants} suspended`,
        },
        {
          label: "Platform Volume",
          value: stats.platformVolume,
          format: formatBDT,
          icon: DollarSign,
          accent: "#10B981",
          sub: "across all tenants (all-time)",
        },
        {
          label: "Active Devices",
          value: stats.activeDevices,
          format: formatNumber,
          icon: Smartphone,
          accent: "#3B82F6",
          sub: "online within the last 45s",
        },
        {
          label: "Txns Today",
          value: stats.txnsToday,
          format: formatNumber,
          icon: TrendingUp,
          accent: "#F59E0B",
          sub: `${stats.newTenantsThisWeek} new tenants this week`,
        },
      ]
    : [];

  const seriesNames =
    volume?.topTenants?.map((t) => t.name).concat(["Other"]) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">
            Platform Overview
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Aggregate metrics across every LogicPay tenant. Updated every 60s.
          </p>
        </div>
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

      {/* Metric cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metricCards.map((m, i) => {
            const Icon = m.icon;
            return (
              <motion.div
                key={m.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                className="sheen-overlay gradient-border-card relative overflow-hidden rounded-lg border border-border bg-card p-6 shadow-inner-glow"
              >
                <div
                  className="absolute inset-x-0 top-0 h-px opacity-70"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${m.accent}, transparent)`,
                  }}
                />
                <div
                  aria-hidden
                  className="absolute -right-12 -top-12 size-32 rounded-full opacity-10 blur-2xl"
                  style={{ backgroundColor: m.accent }}
                />
                <div className="relative flex items-start justify-between">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                    {m.label}
                  </div>
                  <div
                    className="rounded-md bg-secondary p-2"
                    style={{ color: m.accent }}
                  >
                    <Icon className="size-4" />
                  </div>
                </div>
                <div className="relative mt-3 text-2xl font-semibold text-mono text-foreground metric-value-gradient">
                  <AnimatedNumber value={m.value} format={m.format} />
                </div>
                <div className="relative mt-1 text-[11px] text-muted-foreground">
                  {m.sub}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* 7-day volume chart */}
      <div className="rounded-lg border border-border bg-card p-5 shadow-inner-glow">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              7-Day Platform Transaction Volume
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Top 5 tenants by volume (named) + Other bucket
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
          >
            <Activity className="size-3" />
            Live
          </Badge>
        </div>
        {!volume || volume.days.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No transaction volume yet"
            description="Once tenants start processing transactions, this chart will show a 7-day breakdown by tenant."
            tone="info"
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={volume.days}
                margin={{ top: 6, right: 12, left: -8, bottom: 0 }}
              >
                <defs>
                  {seriesNames.map((name, i) => (
                    <linearGradient
                      key={name}
                      id={`supreme-grad-${i}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={CHART_COLORS[i % CHART_COLORS.length]}
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="100%"
                        stopColor={CHART_COLORS[i % CHART_COLORS.length]}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`
                  }
                />
                <RTooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                    color: "var(--foreground)",
                  }}
                  formatter={(val: number) => formatBDT(val)}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11 }}
                  iconType="circle"
                  iconSize={8}
                />
                {seriesNames.map((name, i) => (
                  <Area
                    key={name}
                    type="monotone"
                    dataKey={name}
                    stroke={CHART_COLORS[i % CHART_COLORS.length]}
                    strokeWidth={2}
                    fill={`url(#supreme-grad-${i})`}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent system access logs */}
      <div className="rounded-lg border border-border bg-card p-5 shadow-inner-glow">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ScrollText className="size-4 text-[#DC2626]" />
            <h3 className="text-sm font-semibold text-foreground">
              Recent System Access
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Last 8 events
          </span>
        </div>
        {loading ? (
          <div className="space-y-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="skeleton-row h-8 w-full rounded"
                style={{ animationDelay: `-${i * 0.2}s` }}
              />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="No access log entries yet"
            description="Login attempts, tenant management actions, and other system events will appear here."
            tone="info"
          />
        ) : (
          <div className="max-h-96 overflow-y-auto scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-card text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Actor</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">IP</th>
                  <th className="py-2 font-medium text-right">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr
                    key={l.id}
                    className="row-hover-gradient border-t border-border/50"
                  >
                    <td
                      className="py-2 pr-3 text-mono text-muted-foreground"
                      title={formatDateTime(l.createdAt)}
                    >
                      {timeAgo(l.createdAt)}
                    </td>
                    <td className="py-2 pr-3 text-mono text-foreground">
                      {l.actorLabel || l.actorType}
                    </td>
                    <td className="py-2 pr-3 text-mono text-foreground">
                      {l.action}
                    </td>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {l.actionCategory}
                    </td>
                    <td className="py-2 pr-3 text-mono text-muted-foreground">
                      {l.ipAddress || "—"}
                    </td>
                    <td className="py-2 text-right">
                      <Badge
                        variant="outline"
                        className={
                          l.success
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
                        }
                      >
                        {l.success ? "Success" : "Failed"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
