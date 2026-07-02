"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Loader2,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import {
  formatDateTime,
  formatNumber,
  timeAgo,
} from "@/lib/format";

/* ---------- Types ---------- */

interface UsageStats {
  totalRequests: number;
  lastUsedAt: string | null;
  successCount24h: number;
  failureCount24h: number;
  successRate: number | null;
}

interface DailyPoint {
  date: string; // YYYY-MM-DD
  count: number;
}

interface EndpointBreakdownPoint {
  action: string;
  count: number;
}

interface RecentEvent {
  id: string;
  category: string;
  action: string;
  severity: string;
  message: string;
  detail: unknown;
  ipAddress: string | null;
  actorId: string | null;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}

interface UsageData {
  key: {
    id: string;
    label: string;
    keyPrefix: string;
    keyPreview: string;
    isActive: boolean;
  };
  stats: UsageStats;
  daily: DailyPoint[];
  endpointBreakdown: EndpointBreakdownPoint[];
  recent: RecentEvent[];
}

interface ApiKeyUsageSheetProps {
  apiKeyId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/* ---------- Severity helpers ---------- */

const SEVERITY_DOT: Record<string, string> = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
};

const SEVERITY_BADGE: Record<string, string> = {
  info: "border-info/30 bg-info/10 text-info",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  error: "border-error/30 bg-error/10 text-error",
};

/* ---------- Component ---------- */

export function ApiKeyUsageSheet({
  apiKeyId,
  open,
  onOpenChange,
}: ApiKeyUsageSheetProps) {
  const [data, setData] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    if (!apiKeyId) return;
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/keys/${apiKeyId}/usage`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setNotFound(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        toast.error("Failed to load usage data.");
        return;
      }
      const json = (await res.json()) as UsageData;
      setData(json);
    } catch {
      toast.error("Network error.");
    } finally {
      setLoading(false);
    }
  }, [apiKeyId]);

  useEffect(() => {
    if (open && apiKeyId) {
      setData(null);
      load();
    }
  }, [open, apiKeyId, load]);

  const maskedKey = data
    ? `${data.key.keyPrefix}…${data.key.keyPreview}`
    : "—";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-[480px]"
      >
        {/* Header */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading usage…
            </div>
          ) : notFound ? (
            <div className="py-6 text-sm text-muted-foreground">
              API key not found.
            </div>
          ) : data ? (
            <>
              <div className="flex items-center gap-2">
                <BarChart3 className="size-4 text-info" />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Usage analytics
                </span>
              </div>
              <SheetTitle className="mt-2 text-base font-semibold leading-snug text-foreground">
                {data.key.label}
              </SheetTitle>
              <SheetDescription className="flex items-center gap-2 text-xs">
                <span className="text-mono text-muted-foreground">
                  {maskedKey}
                </span>
                <Badge
                  variant="outline"
                  className={`rounded text-[10px] uppercase ${
                    data.key.isActive
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-border bg-secondary text-muted-foreground"
                  }`}
                >
                  {data.key.isActive ? "Active" : "Inactive"}
                </Badge>
              </SheetDescription>
            </>
          ) : null}
        </SheetHeader>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto scrollbar-thin px-6 py-5">
          {data && !loading && (
            <>
              {/* 4 mini-stat cards */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-2 gap-3"
              >
                <StatCard
                  icon={<Zap className="size-3.5" />}
                  label="Total requests"
                  value={formatNumber(data.stats.totalRequests)}
                  tone="info"
                />
                <StatCard
                  icon={<Clock className="size-3.5" />}
                  label="Last used"
                  value={
                    data.stats.lastUsedAt
                      ? timeAgo(data.stats.lastUsedAt)
                      : "never"
                  }
                  sub={
                    data.stats.lastUsedAt
                      ? formatDateTime(data.stats.lastUsedAt)
                      : undefined
                  }
                  tone="muted"
                />
                <StatCard
                  icon={<CheckCircle2 className="size-3.5" />}
                  label="Success rate (24h)"
                  value={
                    data.stats.successRate == null
                      ? "—"
                      : `${(data.stats.successRate * 100).toFixed(1)}%`
                  }
                  sub={
                    data.stats.successRate == null
                      ? "no recent activity"
                      : `${data.stats.successCount24h} ok · ${data.stats.failureCount24h} fail`
                  }
                  tone={
                    data.stats.successRate == null
                      ? "muted"
                      : data.stats.successRate >= 0.9
                        ? "success"
                        : data.stats.successRate >= 0.5
                          ? "warning"
                          : "error"
                  }
                />
                <StatCard
                  icon={<Activity className="size-3.5" />}
                  label="Status"
                  value={data.key.isActive ? "Active" : "Inactive"}
                  tone={data.key.isActive ? "success" : "error"}
                />
              </motion.section>

              {/* Daily requests chart */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.05 }}
              >
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <BarChart3 className="size-3" />
                  Daily requests · last 14 days
                </h3>
                <div className="gradient-border-card rounded-md border border-border bg-card p-3">
                  <div className="h-[180px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={data.daily}
                        margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
                      >
                        <defs>
                          <linearGradient
                            id="usageGrad"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#3B82F6"
                              stopOpacity={0.35}
                            />
                            <stop
                              offset="100%"
                              stopColor="#3B82F6"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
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
                          tickFormatter={(d: string) => d.slice(5)}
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
                        />
                        <Tooltip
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
                          formatter={(v: number) => [
                            `${formatNumber(v)} calls`,
                            "requests",
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="#3B82F6"
                          strokeWidth={2}
                          fill="url(#usageGrad)"
                          dot={false}
                          activeDot={{ r: 4, fill: "#3B82F6" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </motion.section>

              {/* Endpoint breakdown */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.1 }}
              >
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Activity className="size-3" />
                  Endpoint breakdown · top 5
                </h3>
                {data.endpointBreakdown.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-secondary/10 px-4 py-6 text-center text-xs text-muted-foreground">
                    No endpoint activity recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.endpointBreakdown.map((ep) => {
                      const max = Math.max(
                        ...data.endpointBreakdown.map((e) => e.count),
                        1,
                      );
                      const pct = (ep.count / max) * 100;
                      return (
                        <div
                          key={ep.action}
                          className="rounded-md border border-border bg-secondary/20 px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-mono text-[11px] text-foreground">
                              {ep.action}
                            </span>
                            <span className="text-mono text-xs text-muted-foreground">
                              {formatNumber(ep.count)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border">
                            <div
                              className="h-full rounded-full bg-info transition-[width] duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.section>

              {/* Recent calls timeline */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.15 }}
              >
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Clock className="size-3" />
                  Recent API calls · last 10
                </h3>
                {data.recent.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-secondary/10 px-4 py-6 text-center text-xs text-muted-foreground">
                    No recent activity for this key.
                  </div>
                ) : (
                  <ol className="space-y-2">
                    {data.recent.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-start gap-2 rounded-md border border-border bg-secondary/20 px-3 py-2"
                      >
                        <span
                          className={`mt-1 size-2 shrink-0 rounded-full ${
                            SEVERITY_DOT[ev.severity] || "bg-muted-foreground"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-mono text-[11px] text-foreground">
                              {ev.action}
                            </span>
                            <span
                              className="shrink-0 text-mono text-[10px] text-muted-foreground"
                              title={formatDateTime(ev.createdAt)}
                            >
                              {timeAgo(ev.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                            {ev.message}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={`rounded text-[9px] uppercase ${
                                SEVERITY_BADGE[ev.severity] ||
                                "border-foreground/20 bg-secondary text-muted-foreground"
                              }`}
                            >
                              {ev.severity}
                            </Badge>
                            {ev.actorId && (
                              <span className="truncate text-mono text-[10px] text-muted-foreground">
                                {ev.actorId}
                              </span>
                            )}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </motion.section>

              <Separator />
              <p className="text-[10px] text-muted-foreground">
                Usage is derived from <code className="text-mono">AuditEvent</code>{" "}
                records where{" "}
                <code className="text-mono">targetType=api_key</code>. The
                cached <code className="text-mono">totalRequests</code> counter
                on the key is the lifetime total.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <SheetFooter className="border-t border-border bg-card px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Sub-components ---------- */

type StatTone = "info" | "success" | "warning" | "error" | "muted";

const TONE_RING: Record<StatTone, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
  muted: "text-muted-foreground",
};

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone: StatTone;
}) {
  return (
    <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span className={TONE_RING[tone]}>{icon}</span>
        {label}
      </div>
      <p className="mt-1 truncate text-sm font-semibold text-foreground text-mono">
        {value}
      </p>
      {sub && (
        <p
          className="mt-0.5 truncate text-[10px] text-muted-foreground"
          title={sub}
        >
          {sub}
        </p>
      )}
    </div>
  );
}
