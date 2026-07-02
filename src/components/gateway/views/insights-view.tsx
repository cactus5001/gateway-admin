"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Gauge,
  KeyRound,
  Receipt,
  Repeat,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CardSkeleton, EmptyState } from "../primitives";
import {
  formatBDT,
  formatDateTime,
  formatNumber,
  timeAgo,
} from "@/lib/format";

/* ============================================================
   Types
   ============================================================ */

type Range = "24h" | "7d" | "30d" | "90d";

interface HourlyDistribution {
  hour: number;
  count: number;
  volume: number;
}
interface DailyTrend {
  date: string;
  count: number;
  volume: number;
  successRate: number;
}
interface TypeDistribution {
  type: string;
  count: number;
  volume: number;
  avgAmount: number;
}
interface StatusFlow {
  status: string;
  count: number;
  pct: number;
}
interface AmountBucket {
  bucket: string;
  count: number;
}
interface TopSender {
  senderNumber: string;
  count: number;
  volume: number;
  lastTxnAt: string;
}
interface TxnAnalytics {
  range: string;
  hourlyDistribution: HourlyDistribution[];
  dailyTrend: DailyTrend[];
  typeDistribution: TypeDistribution[];
  statusFlow: StatusFlow[];
  amountDistribution: AmountBucket[];
  topSenders: TopSender[];
  avgProcessingTime: number;
}

interface DevicePerf {
  deviceId: string;
  deviceName: string;
  txnCount: number;
  volume: number;
  successRate: number;
  lastActiveAt: string | null;
  avgHeartbeatInterval: number;
}
interface HeartbeatReliability {
  deviceId: string;
  deviceName: string;
  expectedBeats: number;
  actualBeats: number;
  reliabilityPct: number;
}
interface DeviceTimeline {
  date: string;
  activeCount: number;
  pairedCount: number;
}
interface DeviceAnalytics {
  range: string;
  performanceByDevice: DevicePerf[];
  heartbeatReliability: HeartbeatReliability[];
  captureMethodSplit: { sms: number; notification: number };
  deviceActivityTimeline: DeviceTimeline[];
}

interface TopMerchant {
  keyId: string;
  label: string;
  txnCount: number;
  volume: number;
  successRate: number;
  lastUsedAt: string | null;
}
interface MerchantGrowth {
  date: string;
  newKeys: number;
  activeKeys: number;
}
interface WebhookPerformance {
  totalAttempts: number;
  successCount: number;
  failCount: number;
  avgResponseTime: number;
  successRate: number;
}
interface EndpointUsage {
  endpoint: string;
  count: number;
  avgResponseTime: number;
}
interface MerchantAnalytics {
  range: string;
  topMerchants: TopMerchant[];
  merchantGrowth: MerchantGrowth[];
  webhookPerformance: WebhookPerformance;
  endpointUsage: EndpointUsage[];
}

interface DuplicateAttempt {
  transactionId: string;
  attemptCount: number;
  lastAttemptAt: string;
}
interface AmountAnomaly {
  transactionId: string;
  amount: number;
  zScore: number;
  reason: string;
}
interface VelocityBySender {
  senderNumber: string;
  txnCount: number;
  timeSpanMinutes: number;
  velocityPerHour: number;
}
interface FailedReason {
  reason: string;
  count: number;
  pct: number;
}
interface RiskFactor {
  name: string;
  impact: number;
  detail: string;
}
interface RiskScore {
  score: number;
  factors: RiskFactor[];
}
interface FraudAnalytics {
  range: string;
  duplicateAttempts: DuplicateAttempt[];
  amountAnomalies: AmountAnomaly[];
  velocityBySender: VelocityBySender[];
  failedVerificationReasons: FailedReason[];
  riskScore: RiskScore;
}

/* ============================================================
   Constants / helpers
   ============================================================ */

const COLOR_INFO = "#3B82F6";
const COLOR_SUCCESS = "#22C55E";
const COLOR_WARNING = "#F59E0B";
const COLOR_ERROR = "#EF4444";
const COLOR_BKASH = "#E2136E";
const COLOR_NAGAD = "#F37021";
const COLOR_MUTED = "#888888";
const COLOR_GRID = "#222222";
const COLOR_TOOLTIP_BG = "#1A1A1A";

const RANGE_OPTIONS: Range[] = ["24h", "7d", "30d", "90d"];

const TOOLTIP_STYLE = {
  backgroundColor: COLOR_TOOLTIP_BG,
  border: `1px solid ${COLOR_GRID}`,
  borderRadius: "8px",
  color: "#F5F5F5",
  fontSize: "12px",
  fontFamily: "var(--font-geist-mono)",
} as const;

const AXIS_TICK = {
  fill: "#999999",
  fontSize: 11,
  fontFamily: "var(--font-geist-mono)",
} as const;

function formatHour(h: number): string {
  const period = h < 12 ? "AM" : "PM";
  const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${display}${period}`;
}

function successRateClass(rate: number): string {
  if (rate >= 90) return "text-success";
  if (rate >= 70) return "text-warning";
  return "text-error";
}

function reliabilityClass(pct: number): string {
  if (pct >= 90) return "text-success";
  if (pct >= 70) return "text-warning";
  return "text-error";
}

function reliabilityBarColor(pct: number): string {
  if (pct >= 90) return COLOR_SUCCESS;
  if (pct >= 70) return COLOR_WARNING;
  return COLOR_ERROR;
}

function riskColor(score: number): string {
  if (score >= 80) return COLOR_SUCCESS;
  if (score >= 50) return COLOR_WARNING;
  return COLOR_ERROR;
}

function riskLabel(score: number): string {
  if (score >= 80) return "Low Risk";
  if (score >= 50) return "Moderate Risk";
  return "High Risk";
}

/* ============================================================
   Shared subcomponents
   ============================================================ */

function Card({
  title,
  subtitle,
  icon: Icon,
  right,
  children,
  className,
  delay = 0,
  action,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  delay?: number;
  action?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className={`gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow ${className ?? ""}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="rounded-md bg-secondary p-2 text-info">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
        </div>
        {action ?? right}
      </div>
      {children}
    </motion.div>
  );
}

function RangeSelector({
  value,
  onChange,
}: {
  value: Range;
  onChange: (r: Range) => void;
}) {
  return (
    <div className="flex items-center rounded-md border border-border bg-card p-0.5">
      {RANGE_OPTIONS.map((r) => (
        <button
          key={r}
          onClick={() => onChange(r)}
          className={`rounded px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors ${
            value === r
              ? "bg-secondary text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  hint?: string;
  accent: string;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-lg border border-border bg-card p-4"
      style={{ borderTopColor: accent, borderTopWidth: "2px" }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <div
          className="rounded-md p-1.5"
          style={{ backgroundColor: `${accent}1a`, color: accent }}
        >
          <Icon className="size-3.5" />
        </div>
      </div>
      <div className="mt-2 text-xl font-semibold text-mono text-foreground">
        {value}
      </div>
      {hint && (
        <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div>
      )}
    </div>
  );
}

function InsightEmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      className="py-10"
    />
  );
}

/* ============================================================
   Transactions Tab
   ============================================================ */

function TransactionsTab({ range }: { range: Range }) {
  const [data, setData] = useState<TxnAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/transactions?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as TxnAnalytics;
      setData(json);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  // Find peak hour for highlight (must be computed before any early return)
  const peakHour = useMemo(() => {
    if (!data) return -1;
    let max = 0;
    let peak = -1;
    for (const h of data.hourlyDistribution) {
      if (h.count > max) {
        max = h.count;
        peak = h.hour;
      }
    }
    return peak;
  }, [data]);

  const peakHours = useMemo(() => {
    if (!data || peakHour < 0) return new Set<number>();
    const peakSet = new Set<number>([peakHour]);
    // include adjacent hours if they have at least 60% of peak count
    const threshold = data.hourlyDistribution.find((h) => h.hour === peakHour)?.count ?? 0;
    for (const h of data.hourlyDistribution) {
      if (h.hour !== peakHour && h.count >= threshold * 0.6) {
        peakSet.add(h.hour);
      }
    }
    return peakSet;
  }, [peakHour, data]);

  if (loading || !data) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton className="lg:col-span-2" />
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  // Type distribution colors
  const typeColorMap: Record<string, string> = {
    CASH_IN: COLOR_BKASH,
    PAYMENT: COLOR_NAGAD,
    SEND_MONEY: COLOR_INFO,
    CASH_OUT: COLOR_SUCCESS,
  };

  // Status flow order (PENDING → VERIFIED → ... )
  const statusFlowOrder = ["PENDING", "VERIFIED", "REFUNDED", "DISPUTED", "FAILED"];
  const statusColorMap: Record<string, string> = {
    PENDING: COLOR_WARNING,
    VERIFIED: COLOR_SUCCESS,
    REFUNDED: COLOR_MUTED,
    DISPUTED: COLOR_INFO,
    FAILED: COLOR_ERROR,
  };
  const statusOrdered = statusFlowOrder
    .map((s) => data.statusFlow.find((x) => x.status === s))
    .filter(Boolean) as StatusFlow[];

  return (
    <div className="space-y-4">
      {/* Top stat strip — Avg processing time */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          icon={Clock}
          label="Avg Processing Time"
          value={
            data.avgProcessingTime > 0
              ? `${data.avgProcessingTime.toFixed(1)}s`
              : "—"
          }
          hint="capture → verify"
          accent={COLOR_INFO}
        />
        <StatTile
          icon={Receipt}
          label="Total Transactions"
          value={formatNumber(
            data.dailyTrend.reduce((s, d) => s + d.count, 0),
          )}
          hint={`last ${range}`}
          accent={COLOR_BKASH}
        />
        <StatTile
          icon={TrendingUp}
          label="Total Volume"
          value={formatBDT(
            data.dailyTrend.reduce((s, d) => s + d.volume, 0),
          )}
          hint={`last ${range}`}
          accent={COLOR_SUCCESS}
        />
        <StatTile
          icon={Users}
          label="Unique Senders"
          value={formatNumber(data.topSenders.length)}
          hint="top 10 by volume"
          accent={COLOR_NAGAD}
        />
      </div>

      {/* Hourly distribution */}
      <Card
        title="Hourly distribution"
        subtitle="Transaction count by hour of day · peak hours highlighted"
        icon={Clock}
        delay={0.05}
        right={
          peakHour >= 0 ? (
            <Badge className="border-info/30 bg-info/10 text-info">
              Peak: {formatHour(peakHour)}
            </Badge>
          ) : null
        }
      >
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data.hourlyDistribution}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id="infoGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR_INFO} stopOpacity={0.9} />
                  <stop offset="100%" stopColor={COLOR_INFO} stopOpacity={0.4} />
                </linearGradient>
                <linearGradient id="peakGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR_BKASH} stopOpacity={0.9} />
                  <stop offset="100%" stopColor={COLOR_BKASH} stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={COLOR_GRID}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="hour"
                stroke="#404040"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: COLOR_GRID }}
                tickFormatter={(h) => `${h}`}
              />
              <YAxis
                stroke="#404040"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: COLOR_GRID }}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: "#999999" }}
                itemStyle={{ color: "#F5F5F5" }}
                labelFormatter={(h) => `Hour ${h} · ${formatHour(Number(h))}`}
                formatter={(_v: number, name: string, item: { payload?: HourlyDistribution }) => {
                  if (!item.payload) return ["—", name];
                  return [
                    `${formatNumber(item.payload.count)} txns · ${formatBDT(item.payload.volume)}`,
                    name,
                  ];
                }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={28}>
                {data.hourlyDistribution.map((entry) => (
                  <Cell
                    key={`hour-${entry.hour}`}
                    fill={peakHours.has(entry.hour) ? "url(#peakGrad)" : "url(#infoGrad)"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Daily trend — ComposedChart with bars + line */}
      <Card
        title="Daily trend"
        subtitle={`Volume (bars) + success rate (line) over the last ${range}`}
        icon={TrendingUp}
        delay={0.1}
      >
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={data.dailyTrend}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id="dailyVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR_SUCCESS} stopOpacity={0.7} />
                  <stop offset="100%" stopColor={COLOR_SUCCESS} stopOpacity={0.15} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={COLOR_GRID}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                stroke="#404040"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: COLOR_GRID }}
                minTickGap={20}
              />
              <YAxis
                yAxisId="left"
                stroke="#404040"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: COLOR_GRID }}
                tickFormatter={(v) =>
                  v >= 1000 ? `৳${(v / 1000).toFixed(0)}k` : `৳${v}`
                }
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#404040"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: COLOR_GRID }}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: "#999999" }}
                itemStyle={{ color: "#F5F5F5" }}
                formatter={(v: number, name: string) => {
                  if (name === "volume") return [formatBDT(v), "Volume"];
                  if (name === "successRate") return [`${v}%`, "Success rate"];
                  return [String(v), name];
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="volume"
                fill="url(#dailyVolGrad)"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="successRate"
                stroke={COLOR_INFO}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: COLOR_INFO }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Type distribution + Amount distribution side-by-side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Type distribution"
          subtitle="Volume + count + avg amount per transaction type"
          icon={BarChart3}
          delay={0.15}
        >
          {data.typeDistribution.every((t) => t.count === 0) ? (
            <InsightEmptyState
              icon={Receipt}
              title="No transactions in range"
              description="Capture or simulate an SMS to populate this view."
            />
          ) : (
            <div className="space-y-3">
              {data.typeDistribution.map((t) => {
                const maxVolume = Math.max(
                  ...data.typeDistribution.map((x) => x.volume),
                  1,
                );
                const color = typeColorMap[t.type] ?? COLOR_INFO;
                return (
                  <div key={t.type}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-medium text-foreground">
                          {t.type.replace("_", " ")}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-mono text-muted-foreground">
                        <span>{formatNumber(t.count)} txns</span>
                        <span>· {formatBDT(t.volume)}</span>
                        <span>· avg {formatBDT(t.avgAmount)}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${(t.volume / maxVolume) * 100}%`,
                          backgroundColor: color,
                          opacity: 0.85,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title="Amount distribution"
          subtitle="Transactions grouped by gross-amount bucket"
          icon={BarChart3}
          delay={0.2}
        >
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.amountDistribution}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  stroke={COLOR_GRID}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="bucket"
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                />
                <YAxis
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#999999" }}
                  itemStyle={{ color: "#F5F5F5" }}
                  formatter={(v: number) => [`${formatNumber(v)} txns`, "Count"]}
                  labelFormatter={(l) => `Amount: ${l} BDT`}
                />
                <Bar
                  dataKey="count"
                  fill={COLOR_INFO}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Status flow funnel */}
      <Card
        title="Status flow"
        subtitle="PENDING → VERIFIED → (REFUNDED / DISPUTED / FAILED) — funnel view"
        icon={Activity}
        delay={0.25}
      >
        {data.statusFlow.every((s) => s.count === 0) ? (
          <InsightEmptyState
            icon={Activity}
            title="No status data"
            description="No transactions captured in this range yet."
          />
        ) : (
          <div className="flex flex-wrap items-stretch gap-3">
            {statusOrdered.map((s, i) => {
              const color = statusColorMap[s.status] ?? COLOR_MUTED;
              const isLast = i === statusOrdered.length - 1;
              return (
                <div
                  key={s.status}
                  className="flex flex-1 min-w-[140px] items-center"
                >
                  <div
                    className="flex-1 rounded-lg border p-4"
                    style={{
                      borderColor: `${color}40`,
                      backgroundColor: `${color}10`,
                    }}
                  >
                    <div
                      className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color }}
                    >
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {s.status}
                    </div>
                    <div className="mt-2 text-2xl font-semibold text-mono text-foreground">
                      {formatNumber(s.count)}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {s.pct.toFixed(1)}% of total
                    </div>
                  </div>
                  {!isLast && (
                    <div
                      className="px-2 text-muted-foreground/40"
                      aria-hidden
                    >
                      →
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Top senders table */}
      <Card
        title="Top senders"
        subtitle="Top 10 sender numbers by transaction volume"
        icon={Users}
        delay={0.3}
      >
        {data.topSenders.length === 0 ? (
          <InsightEmptyState
            icon={Users}
            title="No senders yet"
            description="Senders will appear here once transactions are captured."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">#</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Sender number</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Count</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Volume</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Last activity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topSenders.map((s, i) => (
                  <TableRow
                    key={s.senderNumber}
                    className="row-hover-accent border-border"
                  >
                    <TableCell className="text-mono text-xs text-muted-foreground">
                      {i + 1}
                    </TableCell>
                    <TableCell className="text-mono text-xs text-foreground">
                      {s.senderNumber}
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-foreground">
                      {formatNumber(s.count)}
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-foreground">
                      {formatBDT(s.volume)}
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-muted-foreground">
                      {timeAgo(s.lastTxnAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ============================================================
   Devices Tab
   ============================================================ */

function DevicesTab({ range }: { range: "7d" | "30d" | "90d" }) {
  const [data, setData] = useState<DeviceAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState<"txnCount" | "volume" | "successRate" | "reliability">("txnCount");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/devices?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as DeviceAnalytics;
      setData(json);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSort = (k: typeof sortKey) => {
    if (sortKey === k) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  if (loading || !data) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton className="lg:col-span-2" />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  // Build reliability lookup keyed by deviceId for table sort
  const reliabilityMap = new Map<string, number>();
  for (const r of data.heartbeatReliability) {
    reliabilityMap.set(r.deviceId, r.reliabilityPct);
  }

  const sortedDevices = [...data.performanceByDevice].sort((a, b) => {
    let av: number;
    let bv: number;
    if (sortKey === "reliability") {
      av = reliabilityMap.get(a.deviceId) ?? 0;
      bv = reliabilityMap.get(b.deviceId) ?? 0;
    } else {
      av = a[sortKey];
      bv = b[sortKey];
    }
    return sortDir === "asc" ? av - bv : bv - av;
  });

  const captureTotal =
    data.captureMethodSplit.sms + data.captureMethodSplit.notification;
  const capturePie =
    captureTotal === 0
      ? []
      : [
          {
            name: "SMS",
            value: data.captureMethodSplit.sms,
            color: COLOR_INFO,
          },
          {
            name: "Notification",
            value: data.captureMethodSplit.notification,
            color: COLOR_NAGAD,
          },
        ];

  const SortHeader = ({
    label,
    k,
    align = "right",
  }: {
    label: string;
    k: typeof sortKey;
    align?: "left" | "right";
  }) => (
    <TableHead
      className={`text-xs uppercase tracking-wider text-muted-foreground ${align === "right" ? "text-right" : ""}`}
    >
      <button
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {sortKey === k ? (
          sortDir === "asc" ? (
            <ChevronUp className="size-3" />
          ) : (
            <ChevronDown className="size-3" />
          )
        ) : null}
      </button>
    </TableHead>
  );

  return (
    <div className="space-y-4">
      {/* Capture method + summary stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          icon={Smartphone}
          label="Paired Devices"
          value={formatNumber(data.performanceByDevice.length)}
          hint={`last ${range}`}
          accent={COLOR_INFO}
        />
        <StatTile
          icon={Activity}
          label="Total Txns"
          value={formatNumber(
            data.performanceByDevice.reduce((s, d) => s + d.txnCount, 0),
          )}
          hint={`last ${range}`}
          accent={COLOR_BKASH}
        />
        <StatTile
          icon={Cpu}
          label="SMS Captures"
          value={formatNumber(data.captureMethodSplit.sms)}
          hint="via SMS listener"
          accent={COLOR_INFO}
        />
        <StatTile
          icon={Zap}
          label="Notification Captures"
          value={formatNumber(data.captureMethodSplit.notification)}
          hint="via notification listener"
          accent={COLOR_NAGAD}
        />
      </div>

      {/* Device performance table */}
      <Card
        title="Device performance"
        subtitle="Sortable performance metrics per paired device"
        icon={Smartphone}
        delay={0.05}
      >
        {data.performanceByDevice.length === 0 ? (
          <InsightEmptyState
            icon={Smartphone}
            title="No paired devices"
            description="Pair a device via the Devices view to see performance metrics."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Device</TableHead>
                  <SortHeader label="Txns" k="txnCount" />
                  <SortHeader label="Volume" k="volume" />
                  <SortHeader label="Success" k="successRate" />
                  <SortHeader label="Reliability" k="reliability" />
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">
                    Last active
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedDevices.map((d) => {
                  const reliability = reliabilityMap.get(d.deviceId) ?? 0;
                  return (
                    <TableRow
                      key={d.deviceId}
                      className="row-hover-accent border-border"
                    >
                      <TableCell className="text-xs font-medium text-foreground">
                        {d.deviceName}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-foreground">
                        {formatNumber(d.txnCount)}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-foreground">
                        {formatBDT(d.volume)}
                      </TableCell>
                      <TableCell
                        className={`text-right text-mono text-xs font-medium ${successRateClass(d.successRate)}`}
                      >
                        {d.successRate.toFixed(1)}%
                      </TableCell>
                      <TableCell
                        className={`text-right text-mono text-xs font-medium ${reliabilityClass(reliability)}`}
                      >
                        {reliability.toFixed(1)}%
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-muted-foreground">
                        {d.lastActiveAt ? timeAgo(d.lastActiveAt) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Heartbeat reliability + Capture method split side-by-side */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Heartbeat reliability"
          subtitle="Actual vs expected heartbeats per device"
          icon={Activity}
          delay={0.1}
          className="lg:col-span-2"
        >
          {data.heartbeatReliability.length === 0 ? (
            <InsightEmptyState
              icon={Activity}
              title="No heartbeat data"
              description="Pair a device and start sending heartbeats to see reliability."
            />
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.heartbeatReliability}
                  layout="vertical"
                  margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    stroke={COLOR_GRID}
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    stroke="#404040"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="deviceName"
                    stroke="#404040"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    width={110}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ color: "#999999" }}
                    itemStyle={{ color: "#F5F5F5" }}
                    formatter={(_v: number, _name: string, item: { payload?: HeartbeatReliability }) => {
                      if (!item.payload) return ["—"];
                      return [
                        `${item.payload.reliabilityPct.toFixed(1)}% · ${item.payload.actualBeats}/${item.payload.expectedBeats} beats`,
                        "Reliability",
                      ];
                    }}
                  />
                  <Bar dataKey="reliabilityPct" radius={[0, 4, 4, 0]} maxBarSize={26}>
                    {data.heartbeatReliability.map((entry) => (
                      <Cell
                        key={`hb-${entry.deviceId}`}
                        fill={reliabilityBarColor(entry.reliabilityPct)}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Capture method split"
          subtitle="SMS listener vs notification listener"
          icon={Cpu}
          delay={0.15}
        >
          {captureTotal === 0 ? (
            <InsightEmptyState
              icon={Cpu}
              title="No captures yet"
              description="Captured transactions will appear here."
            />
          ) : (
            <div className="flex flex-col items-center">
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={capturePie}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke={COLOR_GRID}
                    >
                      {capturePie.map((entry, i) => (
                        <Cell key={`cap-${i}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      labelStyle={{ color: "#999999" }}
                      itemStyle={{ color: "#F5F5F5" }}
                      formatter={(v: number, name: string) => [
                        `${formatNumber(v)} (${captureTotal > 0 ? ((v / captureTotal) * 100).toFixed(1) : "0"}%)`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: COLOR_INFO }}
                    />
                    <span className="text-muted-foreground">SMS</span>
                  </span>
                  <span className="text-mono text-foreground">
                    {formatNumber(data.captureMethodSplit.sms)} (
                    {captureTotal > 0
                      ? ((data.captureMethodSplit.sms / captureTotal) * 100).toFixed(1)
                      : "0"}
                    %)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: COLOR_NAGAD }}
                    />
                    <span className="text-muted-foreground">Notification</span>
                  </span>
                  <span className="text-mono text-foreground">
                    {formatNumber(data.captureMethodSplit.notification)} (
                    {captureTotal > 0
                      ? ((data.captureMethodSplit.notification / captureTotal) * 100).toFixed(1)
                      : "0"}
                    %)
                  </span>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Device activity timeline */}
      <Card
        title="Device activity timeline"
        subtitle="Active vs paired device count over time"
        icon={Activity}
        delay={0.2}
      >
        {data.deviceActivityTimeline.every(
          (d) => d.activeCount === 0 && d.pairedCount === 0,
        ) ? (
          <InsightEmptyState
            icon={Activity}
            title="No device activity"
            description="Pair a device to populate the activity timeline."
          />
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.deviceActivityTimeline}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <defs>
                  <linearGradient id="activeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_SUCCESS} stopOpacity={0.4} />
                    <stop offset="100%" stopColor={COLOR_SUCCESS} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="pairedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_INFO} stopOpacity={0.4} />
                    <stop offset="100%" stopColor={COLOR_INFO} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke={COLOR_GRID}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                  minTickGap={20}
                />
                <YAxis
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#999999" }}
                  itemStyle={{ color: "#F5F5F5" }}
                  formatter={(v: number, name: string) => [
                    formatNumber(v),
                    name === "activeCount" ? "Active" : "Paired",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="pairedCount"
                  stroke={COLOR_INFO}
                  strokeWidth={2}
                  fill="url(#pairedGrad)"
                  dot={false}
                />
                <Area
                  type="monotone"
                  dataKey="activeCount"
                  stroke={COLOR_SUCCESS}
                  strokeWidth={2}
                  fill="url(#activeGrad)"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-3 flex items-center justify-end gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: COLOR_INFO }}
            />
            Paired
          </span>
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: COLOR_SUCCESS }}
            />
            Active
          </span>
        </div>
      </Card>
    </div>
  );
}

/* ============================================================
   Merchants Tab
   ============================================================ */

function MerchantsTab({ range }: { range: "7d" | "30d" | "90d" }) {
  const [data, setData] = useState<MerchantAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/merchants?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as MerchantAnalytics;
      setData(json);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton className="lg:col-span-2" />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const wp = data.webhookPerformance;
  const wpPie =
    wp.totalAttempts === 0
      ? []
      : [
          { name: "Delivered", value: wp.successCount, color: COLOR_SUCCESS },
          { name: "Failed", value: wp.failCount, color: COLOR_ERROR },
        ];

  return (
    <div className="space-y-4">
      {/* Webhook performance stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          icon={Webhook}
          label="Total Attempts"
          value={formatNumber(wp.totalAttempts)}
          hint={`last ${range}`}
          accent={COLOR_INFO}
        />
        <StatTile
          icon={CheckCircle2}
          label="Success Rate"
          value={`${wp.successRate.toFixed(1)}%`}
          hint={`${formatNumber(wp.successCount)} delivered`}
          accent={COLOR_SUCCESS}
        />
        <StatTile
          icon={XCircle}
          label="Failed Deliveries"
          value={formatNumber(wp.failCount)}
          hint={`${wp.totalAttempts > 0 ? ((wp.failCount / wp.totalAttempts) * 100).toFixed(1) : 0}% of attempts`}
          accent={COLOR_ERROR}
        />
        <StatTile
          icon={Clock}
          label="Avg Response Time"
          value={wp.avgResponseTime > 0 ? `${wp.avgResponseTime}ms` : "—"}
          hint="merchant endpoint"
          accent={COLOR_WARNING}
        />
      </div>

      {/* Top merchants table */}
      <Card
        title="Top merchants"
        subtitle="Top 10 API keys by transaction volume"
        icon={KeyRound}
        delay={0.05}
      >
        {data.topMerchants.every((m) => m.txnCount === 0) ? (
          <InsightEmptyState
            icon={KeyRound}
            title="No merchant activity"
            description="Create an API key and capture transactions to see merchant activity."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">#</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Key label</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Txns</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Volume</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Success</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Last used</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topMerchants.map((m, i) => (
                  <TableRow
                    key={m.keyId}
                    className="row-hover-accent border-border"
                  >
                    <TableCell className="text-mono text-xs text-muted-foreground">
                      {i + 1}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-foreground">
                      {m.label}
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-foreground">
                      {formatNumber(m.txnCount)}
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-foreground">
                      {formatBDT(m.volume)}
                    </TableCell>
                    <TableCell
                      className={`text-right text-mono text-xs font-medium ${successRateClass(m.successRate)}`}
                    >
                      {m.successRate.toFixed(1)}%
                    </TableCell>
                    <TableCell className="text-right text-mono text-xs text-muted-foreground">
                      {m.lastUsedAt ? timeAgo(m.lastUsedAt) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Webhook performance donut + Endpoint usage side-by-side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Webhook performance"
          subtitle="Success vs failure breakdown"
          icon={Webhook}
          delay={0.1}
        >
          {wp.totalAttempts === 0 ? (
            <InsightEmptyState
              icon={Webhook}
              title="No webhook attempts"
              description="Webhook delivery events will appear here once merchants verify transactions."
            />
          ) : (
            <div className="flex flex-col items-center sm:flex-row sm:items-center gap-4">
              <div className="h-[180px] w-full sm:w-1/2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={wpPie}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={2}
                      stroke={COLOR_GRID}
                    >
                      {wpPie.map((entry, i) => (
                        <Cell key={`wp-${i}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      labelStyle={{ color: "#999999" }}
                      itemStyle={{ color: "#F5F5F5" }}
                      formatter={(v: number, name: string) => [
                        `${formatNumber(v)} (${wp.totalAttempts > 0 ? ((v / wp.totalAttempts) * 100).toFixed(1) : 0}%)`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-3 text-xs">
                <div className="rounded-md border border-success/30 bg-success/10 px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-success">
                      <CheckCircle2 className="size-3.5" />
                      Delivered
                    </span>
                    <span className="text-mono font-medium text-foreground">
                      {formatNumber(wp.successCount)}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    {wp.successRate.toFixed(1)}% of {formatNumber(wp.totalAttempts)} attempts
                  </div>
                </div>
                <div className="rounded-md border border-error/30 bg-error/10 px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-error">
                      <XCircle className="size-3.5" />
                      Failed
                    </span>
                    <span className="text-mono font-medium text-foreground">
                      {formatNumber(wp.failCount)}
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    Avg response: {wp.avgResponseTime}ms
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card
          title="Endpoint usage"
          subtitle="v1 endpoint call counts (from audit events)"
          icon={Activity}
          delay={0.15}
        >
          {data.endpointUsage.length === 0 ? (
            <InsightEmptyState
              icon={Activity}
              title="No endpoint calls"
              description="v1 endpoint calls will appear here once merchants start using the API."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.endpointUsage}
                  layout="vertical"
                  margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    stroke={COLOR_GRID}
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    stroke="#404040"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="endpoint"
                    stroke="#404040"
                    tick={{ ...AXIS_TICK, fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    width={180}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ color: "#999999" }}
                    itemStyle={{ color: "#F5F5F5" }}
                    formatter={(v: number, _name: string, item: { payload?: EndpointUsage }) => {
                      if (!item.payload) return [String(v)];
                      return [
                        `${formatNumber(v)} calls · avg ${item.payload.avgResponseTime}ms`,
                        "Usage",
                      ];
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill={COLOR_INFO}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Merchant growth */}
      <Card
        title="Merchant growth"
        subtitle="New API keys created vs keys with activity per day"
        icon={TrendingUp}
        delay={0.2}
      >
        {data.merchantGrowth.every((d) => d.newKeys === 0 && d.activeKeys === 0) ? (
          <InsightEmptyState
            icon={TrendingUp}
            title="No merchant activity yet"
            description="Create API keys and verify transactions to see growth trends."
          />
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.merchantGrowth}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  stroke={COLOR_GRID}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                  minTickGap={20}
                />
                <YAxis
                  stroke="#404040"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={{ stroke: COLOR_GRID }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#999999" }}
                  itemStyle={{ color: "#F5F5F5" }}
                  formatter={(v: number, name: string) => [
                    formatNumber(v),
                    name === "newKeys" ? "New keys" : "Active keys",
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="newKeys"
                  stroke={COLOR_BKASH}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: COLOR_BKASH }}
                />
                <Line
                  type="monotone"
                  dataKey="activeKeys"
                  stroke={COLOR_SUCCESS}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: COLOR_SUCCESS }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="mt-3 flex items-center justify-end gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: COLOR_BKASH }}
            />
            New keys
          </span>
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: COLOR_SUCCESS }}
            />
            Active keys
          </span>
        </div>
      </Card>
    </div>
  );
}

/* ============================================================
   Fraud & Risk Tab
   ============================================================ */

function RiskGauge({ score }: { score: number }) {
  const color = riskColor(score);
  const data = [{ name: "risk", value: score, fill: color }];
  return (
    <div className="relative h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          data={data}
          startAngle={210}
          endAngle={-30}
          innerRadius="70%"
          outerRadius="100%"
          cx="50%"
          cy="55%"
        >
          <PolarAngleAxis
            type="number"
            domain={[0, 100]}
            tick={false}
          />
          <RadialBar
            background={{ fill: "#1A1A1A" }}
            dataKey="value"
            cornerRadius={8}
            forceCornerRadius
          />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-4">
        <div
          className="text-4xl font-bold text-mono"
          style={{ color }}
        >
          {score}
        </div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          / 100
        </div>
        <div
          className="mt-1 text-xs font-semibold uppercase tracking-wider"
          style={{ color }}
        >
          {riskLabel(score)}
        </div>
      </div>
    </div>
  );
}

function FraudTab({ range }: { range: "7d" | "30d" | "90d" }) {
  const [data, setData] = useState<FraudAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/analytics/fraud?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as FraudAnalytics;
      setData(json);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || !data) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton className="lg:col-span-2" />
      </div>
    );
  }

  const rs = data.riskScore;
  const riskColorVal = riskColor(rs.score);

  return (
    <div className="space-y-4">
      {/* Risk score + factors */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Risk score"
          subtitle="Composite fraud-risk assessment (100 = safe)"
          icon={Shield}
          delay={0.05}
          right={
            <ShieldCheck
              className="size-5"
              style={{ color: riskColorVal }}
            />
          }
        >
          <RiskGauge score={rs.score} />
        </Card>

        <Card
          title="Contributing factors"
          subtitle="5 weighted factors influencing the score"
          icon={Gauge}
          delay={0.1}
          className="lg:col-span-2"
        >
          <div className="space-y-3">
            {rs.factors.map((f, i) => {
              const positive = f.impact >= 0;
              const magnitude = Math.min(20, Math.abs(f.impact));
              return (
                <motion.div
                  key={f.name}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.05 }}
                  className="rounded-md border border-border bg-secondary/20 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground">
                          {f.name}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${
                            positive
                              ? "bg-success/10 text-success"
                              : "bg-error/10 text-error"
                          }`}
                        >
                          {positive ? "+" : ""}
                          {f.impact} pts
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {f.detail}
                      </p>
                    </div>
                    <div
                      className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-secondary"
                      aria-hidden
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(magnitude / 20) * 100}%`,
                          backgroundColor: positive
                            ? COLOR_SUCCESS
                            : COLOR_ERROR,
                        }}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Amount anomalies + Velocity by sender side-by-side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Amount anomalies"
          subtitle="Transactions >3σ from the mean (statistical outliers)"
          icon={AlertTriangle}
          delay={0.15}
          right={
            data.amountAnomalies.length > 0 ? (
              <Badge className="border-error/30 bg-error/10 text-error">
                {data.amountAnomalies.length} flagged
              </Badge>
            ) : (
              <Badge className="border-success/30 bg-success/10 text-success">
                Clean
              </Badge>
            )
          }
        >
          {data.amountAnomalies.length === 0 ? (
            <InsightEmptyState
              icon={CheckCircle2}
              title="No amount anomalies"
              description="No transactions exceeded 3 standard deviations from the mean."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Txn ID</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Amount</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Z-score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.amountAnomalies.slice(0, 15).map((a) => (
                    <TableRow
                      key={a.transactionId}
                      className="row-hover-accent border-border"
                    >
                      <TableCell className="text-mono text-xs text-foreground">
                        {a.transactionId.length > 16
                          ? `${a.transactionId.slice(0, 14)}…`
                          : a.transactionId}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-foreground">
                        {formatBDT(a.amount)}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs font-medium text-error">
                        {a.zScore.toFixed(2)}σ
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {data.amountAnomalies.length > 15 && (
                <div className="mt-2 text-center text-[10px] text-muted-foreground">
                  Showing 15 of {data.amountAnomalies.length} anomalies
                </div>
              )}
            </div>
          )}
        </Card>

        <Card
          title="Velocity by sender"
          subtitle="Senders with >5 txns in any 60-minute window"
          icon={Zap}
          delay={0.2}
          right={
            data.velocityBySender.length > 0 ? (
              <Badge className="border-warning/30 bg-warning/10 text-warning">
                {data.velocityBySender.length} flagged
              </Badge>
            ) : (
              <Badge className="border-success/30 bg-success/10 text-success">
                Clean
              </Badge>
            )
          }
        >
          {data.velocityBySender.length === 0 ? (
            <InsightEmptyState
              icon={CheckCircle2}
              title="No velocity anomalies"
              description="No senders exceeded 5 transactions within 60 minutes."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Sender</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Txns</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Window</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Velocity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.velocityBySender.map((v) => (
                    <TableRow
                      key={v.senderNumber}
                      className="row-hover-accent border-border"
                    >
                      <TableCell className="text-mono text-xs text-foreground">
                        {v.senderNumber}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-foreground">
                        {formatNumber(v.txnCount)}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-muted-foreground">
                        {v.timeSpanMinutes.toFixed(1)} min
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs font-medium text-warning">
                        {v.velocityPerHour.toFixed(1)}/hr
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      {/* Failed verification reasons + Duplicate attempts side-by-side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Failed verification reasons"
          subtitle="Why merchant payment verifications were rejected"
          icon={XCircle}
          delay={0.25}
        >
          {data.failedVerificationReasons.length === 0 ? (
            <InsightEmptyState
              icon={CheckCircle2}
              title="No verification failures"
              description="All merchant verification attempts have succeeded."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.failedVerificationReasons}
                  layout="vertical"
                  margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    stroke={COLOR_GRID}
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    stroke="#404040"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="reason"
                    stroke="#404040"
                    tick={{ ...AXIS_TICK, fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: COLOR_GRID }}
                    width={160}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={{ color: "#999999" }}
                    itemStyle={{ color: "#F5F5F5" }}
                    formatter={(_v: number, _name: string, item: { payload?: FailedReason }) => {
                      if (!item.payload) return ["—"];
                      return [
                        `${formatNumber(item.payload.count)} (${item.payload.pct.toFixed(1)}%)`,
                        "Failures",
                      ];
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill={COLOR_ERROR}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Duplicate attempts"
          subtitle="Single-consume protection (transactions verified multiple times)"
          icon={Repeat}
          delay={0.3}
          right={
            data.duplicateAttempts.length === 0 ? (
              <Badge className="border-success/30 bg-success/10 text-success">
                <ShieldCheck className="size-3" />
                Protected
              </Badge>
            ) : (
              <Badge className="border-warning/30 bg-warning/10 text-warning">
                {data.duplicateAttempts.length} blocked
              </Badge>
            )
          }
        >
          {data.duplicateAttempts.length === 0 ? (
            <InsightEmptyState
              icon={ShieldCheck}
              title="No duplicate verification attempts detected"
              description="Single-consume protection is active — each captured transaction can only satisfy one payment intent."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">Txn ID</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Attempts</TableHead>
                    <TableHead className="text-right text-xs uppercase tracking-wider text-muted-foreground">Last attempt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.duplicateAttempts.slice(0, 10).map((d) => (
                    <TableRow
                      key={d.transactionId}
                      className="row-hover-accent border-border"
                    >
                      <TableCell className="text-mono text-xs text-foreground">
                        {d.transactionId.length > 16
                          ? `${d.transactionId.slice(0, 14)}…`
                          : d.transactionId}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs font-medium text-warning">
                        {d.attemptCount}
                      </TableCell>
                      <TableCell className="text-right text-mono text-xs text-muted-foreground">
                        {formatDateTime(d.lastAttemptAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ============================================================
   Insights View (root)
   ============================================================ */

export function InsightsView() {
  const [range, setRange] = useState<Range>("7d");
  const [tab, setTab] = useState<"transactions" | "devices" | "merchants" | "fraud">("transactions");

  // Devices / Merchants / Fraud tabs only support 7d / 30d / 90d.
  // When the global range is 24h and the active tab is one of those,
  // we coerce the per-tab range to "7d".
  const txnRange = range; // 24h is valid for transactions
  const longRange: "7d" | "30d" | "90d" =
    range === "24h" ? "7d" : (range as "7d" | "30d" | "90d");

  const rangeLabel = range === "24h" ? "24 hours" : range === "7d" ? "7 days" : range === "30d" ? "30 days" : "90 days";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground section-heading-accent">
            Insights &amp; Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Deep analytics on transactions, devices, merchants, and fraud indicators · last {rangeLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RangeSelector value={range} onChange={setRange} />
        </div>
      </div>

      {/* Tab navigation */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="transactions">
            <Receipt className="size-3.5" />
            <span>Transactions</span>
          </TabsTrigger>
          <TabsTrigger value="devices">
            <Smartphone className="size-3.5" />
            <span>Devices</span>
          </TabsTrigger>
          <TabsTrigger value="merchants">
            <KeyRound className="size-3.5" />
            <span>Merchants</span>
          </TabsTrigger>
          <TabsTrigger value="fraud">
            <ShieldAlert className="size-3.5" />
            <span>Fraud &amp; Risk</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="mt-4">
          <TransactionsTab range={txnRange} />
        </TabsContent>
        <TabsContent value="devices" className="mt-4">
          <DevicesTab range={longRange} />
        </TabsContent>
        <TabsContent value="merchants" className="mt-4">
          <MerchantsTab range={longRange} />
        </TabsContent>
        <TabsContent value="fraud" className="mt-4">
          <FraudTab range={longRange} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
