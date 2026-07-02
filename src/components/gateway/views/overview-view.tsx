"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useAnimationFrame,
  useMotionValue,
} from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Clock,
  DollarSign,
  Download,
  FileText,
  Gauge,
  Key,
  RefreshCw,
  Send,
  Smartphone,
  TrendingUp,
  Server,
  Wifi,
  Database,
  ShieldCheck,
  Webhook,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CardSkeleton, EmptyState, PlatformPill } from "../primitives";
import { AnimatedNumber } from "../animated-number";
import {
  useTransactionStore,
  type TransactionRow,
} from "@/lib/stores/realtime-store";
import { useAppStore, type AppView } from "@/lib/stores/app-store";
import { formatBDT, formatNumber, timeAgo } from "@/lib/format";

/* ---------- Heatmap types ---------- */
interface HeatmapCell {
  day: number; // 0-6 (Sun-Sat)
  hour: number; // 0-23
  volume: number;
  count: number;
}

interface HeatmapData {
  cells: HeatmapCell[];
}

/* ---------- Activity feed types ---------- */
type ActivityFilter = "all" | "transactions" | "devices" | "auth";

interface ActivityFeedItem {
  id: string;
  type: "transaction" | "device" | "auth";
  severity: "info" | "success" | "warning" | "error";
  action: string;
  message: string;
  platform?: "bKash" | "Nagad";
  amount?: number;
  createdAt: string;
}

interface PlatformBreakdown {
  count: number;
  volume: number;
}

interface TypeBreakdownItem {
  type: string;
  count: number;
  volume: number;
}

interface StatusBreakdownItem {
  status: string;
  count: number;
}

interface OverviewStats {
  range?: string;
  totalVolume: number;
  todayVolume: number;
  volumeChangePct: number;
  todayTxns: number;
  yesterdayTxns: number;
  activeDevices: number;
  pairedDevices: number;
  successRate: number;
  chartSeries: { hour: string; bKash: number; Nagad: number }[];
  platformBreakdown: { bKash: PlatformBreakdown; Nagad: PlatformBreakdown };
  typeBreakdown: TypeBreakdownItem[];
  statusBreakdown: StatusBreakdownItem[];
}

const bdtFmt = (n: number) => formatBDT(n);
const numFmt = (n: number) => formatNumber(Math.round(n));

interface MetricCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  format: (n: number) => string;
  subtitle: React.ReactNode;
  delay: number;
  accent?: string;
  valueChanged?: "up" | "down" | null;
}

function MetricCard({
  icon: Icon,
  label,
  value,
  format,
  subtitle,
  delay,
  accent,
  valueChanged,
}: MetricCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className={`sheen-overlay metric-card-hover gradient-border-card relative overflow-hidden rounded-lg border bg-card p-6 shadow-inner-glow transition-colors duration-300 ${
        valueChanged === "up"
          ? "border-success/50"
          : valueChanged === "down"
            ? "border-error/50"
            : "border-border"
      }`}
    >
      {accent && (
        <>
          <div
            className="absolute inset-x-0 top-0 h-px opacity-70"
            style={{
              background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
            }}
          />
          <div
            className="absolute -right-12 -top-12 size-32 rounded-full opacity-10 blur-2xl"
            style={{ backgroundColor: accent }}
          />
        </>
      )}
      {/* Brief border-glow flash when the value changes */}
      <AnimatePresence>
        {valueChanged ? (
          <motion.div
            key={valueChanged}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`pointer-events-none absolute inset-0 rounded-lg ${
              valueChanged === "up"
                ? "shadow-[0_0_0_1px_rgba(34,197,94,0.45),0_0_28px_-6px_rgba(34,197,94,0.6)]"
                : "shadow-[0_0_0_1px_rgba(239,68,68,0.45),0_0_28px_-6px_rgba(239,68,68,0.6)]"
            }`}
          />
        ) : null}
      </AnimatePresence>
      <div className="relative flex items-start justify-between">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div
          className="rounded-md bg-secondary p-2 transition-colors"
          style={accent ? { color: accent } : undefined}
        >
          <Icon className="size-4" />
        </div>
      </div>
      <div className="relative mt-3 flex items-center gap-1.5 text-2xl font-semibold text-mono text-foreground metric-value-gradient">
        <AnimatedNumber value={value} format={format} />
        <AnimatePresence>
          {valueChanged ? (
            <motion.span
              key={valueChanged}
              initial={{ opacity: 0, scale: 0.5, x: -4 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ duration: 0.2 }}
              className={valueChanged === "up" ? "text-success" : "text-error"}
            >
              {valueChanged === "up" ? (
                <ArrowUpRight className="size-4" />
              ) : (
                <ArrowDownRight className="size-4" />
              )}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="relative mt-1 text-xs text-muted-foreground">{subtitle}</div>
    </motion.div>
  );
}

/** Red "LIVE" pill used on the activity ticker */
function LivePill() {
  return (
    <div className="flex shrink-0 items-center gap-1.5 rounded-md border border-error/30 bg-error/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-error">
      <span className="relative inline-flex size-1.5">
        <span className="absolute inline-flex size-full rounded-full bg-error animate-ping-soft" />
        <span className="relative inline-flex size-1.5 rounded-full bg-error" />
      </span>
      Live
    </div>
  );
}

/** One item in the live activity ticker */
function TickerItem({ t }: { t: TransactionRow }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: 0.25 }}
      className="flex items-center gap-2 text-xs"
    >
      <PlatformPill platform={t.platform} />
      <span className="max-w-[140px] truncate text-mono text-muted-foreground">
        {t.transactionId}
      </span>
      <span className="text-mono font-medium text-foreground">
        {formatBDT(t.netAmount)}
      </span>
      <span className="text-[10px] text-muted-foreground">
        {timeAgo(t.createdAt)}
      </span>
      <span className="size-1 rounded-full bg-border" />
    </motion.div>
  );
}

/**
 * Horizontal scrolling marquee of the 5 most recent transactions.
 * Uses a duplicated list + requestAnimationFrame-driven translateX for a
 * seamless loop that pauses on hover. AnimatePresence handles new items
 * fading in from the right and old ones fading out to the left.
 */
function LiveActivityTicker({ txns }: { txns: TransactionRow[] }) {
  const tickerTxns = txns.slice(0, 5);
  // Duplicate for seamless loop
  const items = useMemo(
    () => (tickerTxns.length > 0 ? [...tickerTxns, ...tickerTxns] : []),
    // recompute whenever the source txn array changes (covers reordering + new arrivals)
    [txns],
  );

  const x = useMotionValue(0);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  const contentRef = useRef<HTMLDivElement>(null);

  useAnimationFrame((_t, delta) => {
    if (pausedRef.current || !contentRef.current) return;
    const halfWidth = contentRef.current.scrollWidth / 2;
    if (halfWidth <= 0) return;
    let next = x.get() - (delta / 1000) * 30; // 30 px / second
    if (next <= -halfWidth) next += halfWidth;
    x.set(next);
  });

  if (tickerTxns.length === 0) {
    return (
      <div className="gradient-border-card overflow-hidden rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-3">
          <LivePill />
          <div className="flex-1 py-1.5 text-center text-xs text-muted-foreground">
            No live activity yet — simulate an SMS to see transactions flow in
            real time.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="gradient-border-card overflow-hidden rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-3">
        <LivePill />
        <div
          className="relative flex-1 overflow-hidden"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <motion.div
            ref={contentRef}
            className="flex items-center gap-4 whitespace-nowrap will-change-transform"
            style={{ x }}
          >
            <AnimatePresence initial={false}>
              {items.map((t, idx) => (
                <TickerItem key={`${t.id}-${idx}`} t={t} />
              ))}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/** A single mini-stat tile for the 24h delta strip */
function DeltaMini({
  icon: Icon,
  label,
  value,
  delta,
  deltaSuffix,
  hint,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  delta?: string;
  deltaSuffix?: string;
  hint?: string;
  tone: "success" | "error" | "muted";
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "error"
        ? "text-error"
        : "text-muted-foreground";
  const iconBg =
    tone === "success"
      ? "bg-success/10 text-success"
      : tone === "error"
        ? "bg-error/10 text-error"
        : "bg-secondary text-muted-foreground";
  return (
    <div className="flex items-center gap-3 rounded-md border border-border/60 bg-secondary/20 px-3 py-2">
      <div className={`rounded-md p-1.5 ${iconBg}`}>
        <Icon className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-mono text-sm font-semibold text-foreground">
            {value}
          </span>
          {delta ? (
            <span className={`text-mono text-[10px] ${toneClass}`}>
              {delta}
              {deltaSuffix ? <span className="ml-0.5">{deltaSuffix}</span> : null}
            </span>
          ) : null}
          {hint ? (
            <span className="text-[10px] text-muted-foreground">{hint}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ========================================================================
   Transaction Volume Heatmap
   7-day × 24-hour grid colored by volume intensity
   ======================================================================== */

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// Reorder to Mon–Sun for business display
const MON_FIRST_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon=1 … Sat=6, Sun=0

function getIntensityOpacity(volume: number, maxVolume: number): number {
  if (volume === 0) return 0;
  const ratio = maxVolume > 0 ? volume / maxVolume : 0;
  if (ratio <= 0.1) return 0.1;
  if (ratio <= 0.35) return 0.3;
  if (ratio <= 0.65) return 0.6;
  return 0.9;
}

function HeatmapTooltip({
  cell,
  position,
}: {
  cell: HeatmapCell;
  position: { x: number; y: number };
}) {
  const hourEnd = cell.hour + 1;
  return createPortal(
    <div
      className="pointer-events-none fixed z-[9999] rounded-lg border border-border bg-[#1A1A1A] px-3 py-2 text-xs shadow-xl"
      style={{
        left: position.x + 12,
        top: position.y - 10,
      }}
    >
      <div className="font-medium text-foreground">
        {DAY_LABELS[cell.day]}, {String(cell.hour).padStart(2, "0")}:00–{String(hourEnd === 24 ? 0 : hourEnd).padStart(2, "0")}:00
      </div>
      <div className="mt-1 text-muted-foreground">
        Volume: <span className="text-mono text-foreground">{formatBDT(cell.volume)}</span>
      </div>
      <div className="text-muted-foreground">
        Transactions: <span className="text-mono text-foreground">{formatNumber(cell.count)}</span>
      </div>
    </div>,
    document.body,
  );
}

function TransactionHeatmap({ data }: { data: HeatmapData | null }) {
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });

  // Build a lookup map from the data
  const cellMap = useMemo(() => {
    const map = new Map<string, HeatmapCell>();
    if (data?.cells) {
      for (const c of data.cells) {
        map.set(`${c.day}-${c.hour}`, c);
      }
    }
    return map;
  }, [data]);

  // Find max volume for intensity scaling
  const maxVolume = useMemo(() => {
    if (!data?.cells) return 0;
    return Math.max(...data.cells.map((c) => c.volume), 0);
  }, [data]);

  // On mobile, only show hours 6-23 (6am-11pm)
  const hours = useMemo(() => {
    const base = Array.from({ length: 24 }, (_, i) => i);
    return base; // full list; responsive CSS will handle scroll
  }, []);

  const handleMouseEnter = useCallback(
    (cell: HeatmapCell, e: React.MouseEvent) => {
      setHoveredCell(cell);
      setTooltipPos({ x: e.clientX, y: e.clientY });
    },
    [],
  );

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    setTooltipPos((prev) => ({ ...prev, x: e.clientX, y: e.clientY }));
  }, []);

  const handleMouseLeave = useCallback(() => {
    setHoveredCell(null);
  }, []);

  if (!data) {
    return (
      <div className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-foreground">
            Transaction volume heatmap
          </h3>
          <p className="text-xs text-muted-foreground">Loading…</p>
        </div>
        <div className="scan-line relative overflow-hidden rounded-lg">
          <div className="skeleton-row h-48 w-full rounded" />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow"
    >
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground section-heading-accent">
            Transaction volume heatmap
          </h3>
          <p className="text-xs text-muted-foreground">
            Volume intensity by day &amp; hour · last 7 days
          </p>
        </div>
      </div>

      {/* Heatmap grid */}
      <div className="overflow-x-auto pb-2 md:overflow-x-visible">
        <div className="min-w-[640px]">
          {/* Hour labels row */}
          <div className="mb-1 flex items-center">
            <div className="w-10 shrink-0" /> {/* spacer for day labels */}
            {hours.map((h) => (
              <div
                key={h}
                className="flex-1 text-center text-[9px] text-muted-foreground text-mono"
              >
                {h % 3 === 0 ? `${String(h).padStart(2, "0")}` : ""}
              </div>
            ))}
          </div>

          {/* Day rows */}
          {MON_FIRST_ORDER.map((dayIdx) => (
            <div key={dayIdx} className="mb-0.5 flex items-center">
              <div className="w-10 shrink-0 text-[10px] font-medium text-muted-foreground">
                {DAY_LABELS[dayIdx]}
              </div>
              {hours.map((h) => {
                const cell = cellMap.get(`${dayIdx}-${h}`) ?? {
                  day: dayIdx,
                  hour: h,
                  volume: 0,
                  count: 0,
                };
                const opacity = getIntensityOpacity(cell.volume, maxVolume);
                return (
                  <div
                    key={`${dayIdx}-${h}`}
                    className="flex-1 px-0.5"
                    onMouseEnter={(e) => handleMouseEnter(cell, e)}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={handleMouseLeave}
                  >
                    <div
                      className={`aspect-square rounded-[3px] transition-colors duration-150 ${
                        hoveredCell?.day === dayIdx && hoveredCell?.hour === h
                          ? "ring-1 ring-info/60"
                          : ""
                      }`}
                      style={{
                        backgroundColor:
                          opacity > 0
                            ? `rgba(59, 130, 246, ${opacity})`
                            : "rgba(255,255,255,0.03)",
                      }}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-3">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Intensity
        </span>
        {[
          { label: "Empty", opacity: 0, bg: "rgba(255,255,255,0.03)" },
          { label: "Low", opacity: 0.1, bg: "rgba(59,130,246,0.1)" },
          { label: "Medium", opacity: 0.3, bg: "rgba(59,130,246,0.3)" },
          { label: "High", opacity: 0.6, bg: "rgba(59,130,246,0.6)" },
          { label: "Very High", opacity: 0.9, bg: "rgba(59,130,246,0.9)" },
        ].map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5">
            <span
              className="size-3 rounded-[2px]"
              style={{ backgroundColor: l.bg }}
            />
            <span className="text-[10px] text-muted-foreground">{l.label}</span>
          </span>
        ))}
      </div>

      {/* Hover tooltip */}
      {hoveredCell && (
        <HeatmapTooltip cell={hoveredCell} position={tooltipPos} />
      )}
    </motion.div>
  );
}

/* ========================================================================
   Quick Actions Panel
   6 action cards for common admin tasks
   ======================================================================== */

interface QuickAction {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  view: AppView;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    icon: Send,
    title: "Capture payment",
    description: "Simulate an SMS to capture a payment",
    view: "transactions",
  },
  {
    icon: Smartphone,
    title: "Register device",
    description: "Pair a new Android device",
    view: "devices",
  },
  {
    icon: Key,
    title: "Generate API key",
    description: "Create a new merchant key",
    view: "api-keys",
  },
  {
    icon: FileText,
    title: "View documentation",
    description: "API reference & guides",
    view: "documentation",
  },
  {
    icon: Webhook,
    title: "Send test webhook",
    description: "Test your webhook endpoint",
    view: "webhooks",
  },
  {
    icon: Download,
    title: "Export transactions",
    description: "Download CSV of transactions",
    view: "transactions",
  },
];

function QuickActionsPanel() {
  const setView = useAppStore((s) => s.setView);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
    >
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-foreground section-heading-accent">
          Quick actions
        </h3>
        <p className="text-xs text-muted-foreground">
          Common tasks — click to navigate
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {QUICK_ACTIONS.map((action, i) => (
          <motion.button
            key={action.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.05 }}
            onClick={() => setView(action.view)}
            className="chip-lift gradient-border-card group rounded-lg border border-border bg-card p-4 text-left shadow-inner-glow transition-colors hover:border-info/30 hover:bg-secondary/20"
          >
            <div className="flex items-start gap-3">
              <div className="rounded-md bg-info/10 p-2 text-info transition-colors group-hover:bg-info/20">
                <action.icon className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">
                  {action.title}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {action.description}
                </div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-info" />
            </div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}

/* ========================================================================
   Enhanced Activity Feed
   Filterable feed with live badge, severity dots, type badges
   ======================================================================== */

const SEVERITY_COLORS: Record<string, string> = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
};

const TYPE_BADGE_STYLES: Record<string, string> = {
  transaction: "border-[color:var(--bkash)]/30 bg-[color:var(--bkash)]/10 text-[color:var(--bkash)]",
  device: "border-info/30 bg-info/10 text-info",
  auth: "border-warning/30 bg-warning/10 text-warning",
};

/** Build activity feed items from transaction store data */
function buildActivityItems(txns: TransactionRow[]): ActivityFeedItem[] {
  return txns.map((t) => ({
    id: t.id,
    type: "transaction" as const,
    severity:
      t.status === "VERIFIED"
        ? ("success" as const)
        : t.status === "FAILED"
          ? ("error" as const)
          : t.status === "DISPUTED"
            ? ("warning" as const)
            : ("info" as const),
    action: t.status === "VERIFIED" ? "Payment verified" : t.status === "FAILED" ? "Payment failed" : "Payment captured",
    message: `${t.transactionType.replace("_", " ")} · ${t.senderNumber}`,
    platform: t.platform,
    amount: t.netAmount,
    createdAt: t.createdAt,
  }));
}

function EnhancedActivityFeed({ txns }: { txns: TransactionRow[] }) {
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const setView = useAppStore((s) => s.setView);

  const allItems = useMemo(() => buildActivityItems(txns), [txns]);

  const filteredItems = useMemo(() => {
    if (filter === "all") return allItems;
    if (filter === "transactions") return allItems.filter((i) => i.type === "transaction");
    if (filter === "devices") return allItems.filter((i) => i.type === "device");
    if (filter === "auth") return allItems.filter((i) => i.type === "auth");
    return allItems;
  }, [allItems, filter]);

  const displayItems = showAll ? filteredItems.slice(0, 15) : filteredItems.slice(0, 8);

  const FILTER_TABS: { key: ActivityFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "transactions", label: "Transactions" },
    { key: "devices", label: "Devices" },
    { key: "auth", label: "Auth" },
  ];

  return (
    <div className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              Recent activity
              <span className="relative inline-flex items-center gap-1.5 rounded-md border border-error/30 bg-error/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-error">
                <span className="relative inline-flex size-1.5">
                  <span className="absolute inline-flex size-full rounded-full bg-error animate-ping-soft" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-error" />
                </span>
                Live
              </span>
            </h3>
            <p className="text-xs text-muted-foreground">
              Latest captured events
            </p>
          </div>
        </div>
        <button
          onClick={() => setView("audit-log")}
          className="animated-underline inline-flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground"
        >
          View all
          <ChevronRight className="size-3" />
        </button>
      </div>

      {/* Filter tabs */}
      <div className="mb-3 flex items-center gap-1 rounded-md border border-border bg-secondary/40 p-0.5">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setFilter(tab.key);
              setShowAll(false);
            }}
            className={`rounded px-2 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors ${
              filter === tab.key
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {displayItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Activity className="size-4" />
          </div>
          <p className="text-xs text-muted-foreground">
            {filter === "all"
              ? "No activity yet"
              : `No ${filter} events yet`}
          </p>
          <button
            onClick={() => setView("transactions")}
            className="text-[10px] text-foreground underline-offset-2 hover:underline"
          >
            Simulate one →
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <AnimatePresence initial={false}>
            {displayItems.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, scale: 0.96, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25 }}
                className="flex items-center gap-2.5 rounded-md border border-transparent px-2 py-2 transition-colors hover:border-border hover:bg-secondary/40"
              >
                {/* Severity dot */}
                <span
                  className={`size-2 shrink-0 rounded-full ${SEVERITY_COLORS[item.severity] || "bg-muted-foreground"}`}
                />

                {/* Action type badge */}
                <span
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide ${TYPE_BADGE_STYLES[item.type] || "border-border bg-secondary text-muted-foreground"}`}
                >
                  {item.type}
                </span>

                {/* Message */}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] text-foreground">
                    {item.action}
                  </div>
                  <div className="truncate text-[10px] text-muted-foreground">
                    {item.message}
                  </div>
                </div>

                {/* Platform pill (for transactions) */}
                {item.platform && <PlatformPill platform={item.platform} />}

                {/* Amount */}
                {item.amount !== undefined && (
                  <span className="text-mono text-xs font-medium text-foreground">
                    {formatBDT(item.amount)}
                  </span>
                )}

                {/* Relative timestamp */}
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {timeAgo(item.createdAt)}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Show more / less */}
      {filteredItems.length > 8 && (
        <button
          onClick={() => setShowAll((prev) => !prev)}
          className="mt-3 w-full rounded-md border border-border/60 bg-secondary/20 py-1.5 text-center text-[10px] font-medium text-muted-foreground transition-colors hover:border-border hover:text-foreground"
        >
          {showAll
            ? "Show less"
            : `Show more (${filteredItems.length - 8} more)`}
        </button>
      )}
    </div>
  );
}

/* ========================================================================
   Overview View
   ======================================================================== */

export function OverviewView() {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"24h" | "7d" | "30d">("24h");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [chartFlash, setChartFlash] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [heatmapData, setHeatmapData] = useState<HeatmapData | null>(null);

  const txns = useTransactionStore((s) => s.transactions);
  const newTxnIds = useTransactionStore((s) => s.newTxnIds);
  const setView = useAppStore((s) => s.setView);
  const realtimeConnected = useAppStore((s) => s.realtimeConnected);

  // Flash-on-change state per metric
  const [volumeChanged, setVolumeChanged] = useState<"up" | "down" | null>(null);
  const [todayTxnsChanged, setTodayTxnsChanged] = useState<"up" | "down" | null>(null);
  const [activeDevicesChanged, setActiveDevicesChanged] = useState<"up" | "down" | null>(null);
  const [successRateChanged, setSuccessRateChanged] = useState<"up" | "down" | null>(null);

  // Previous-value trackers (refs so they don't trigger re-renders)
  const prevVolumeRef = useRef<number | null>(null);
  const prevTodayTxnsRef = useRef<number | null>(null);
  const prevActiveDevicesRef = useRef<number | null>(null);
  const prevSuccessRateRef = useRef<number | null>(null);
  const fetchTokenRef = useRef(0);
  const chartFlashTimerRef = useRef<number | null>(null);

  const fetchStats = useCallback(async () => {
    const token = ++fetchTokenRef.current;
    setFetching(true);
    try {
      const res = await fetch(`/api/stats/overview?range=${range}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as OverviewStats;
      if (token !== fetchTokenRef.current) return; // a newer fetch is in-flight
      setStats(data);
      setLastUpdated(new Date());
      setSecondsAgo(0);
      // Brief chart-card flash + "Updated" indicator
      setChartFlash(true);
      if (chartFlashTimerRef.current) {
        window.clearTimeout(chartFlashTimerRef.current);
      }
      chartFlashTimerRef.current = window.setTimeout(() => {
        setChartFlash(false);
        chartFlashTimerRef.current = null;
      }, 1000);
    } catch {
      /* ignore network errors — keep last-known stats */
    } finally {
      if (token === fetchTokenRef.current) setFetching(false);
    }
  }, [range]);

  useEffect(() => {
    setLoading(true);
    fetchStats();
    const id = setInterval(fetchStats, 30_000);
    return () => clearInterval(id);
  }, [fetchStats]);

  // Fetch heatmap data (always 7d)
  const fetchHeatmap = useCallback(async () => {
    try {
      const res = await fetch("/api/stats/heatmap?range=7d", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as HeatmapData;
      setHeatmapData(data);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    fetchHeatmap();
    const id = setInterval(fetchHeatmap, 60_000);
    return () => clearInterval(id);
  }, [fetchHeatmap]);

  // Track value changes → flash green/red briefly
  useEffect(() => {
    if (!stats) return;
    const checks: Array<{
      prev: { current: number | null };
      curr: number;
      set: (v: "up" | "down" | null) => void;
    }> = [
      { prev: prevVolumeRef, curr: stats.totalVolume, set: setVolumeChanged },
      { prev: prevTodayTxnsRef, curr: stats.todayTxns, set: setTodayTxnsChanged },
      {
        prev: prevActiveDevicesRef,
        curr: stats.activeDevices,
        set: setActiveDevicesChanged,
      },
      {
        prev: prevSuccessRateRef,
        curr: stats.successRate,
        set: setSuccessRateChanged,
      },
    ];
    for (const { prev, curr, set } of checks) {
      if (prev.current !== null && prev.current !== curr) {
        const dir: "up" | "down" = curr > prev.current ? "up" : "down";
        set(dir);
        window.setTimeout(() => set(null), 1200);
      }
      prev.current = curr;
    }
  }, [stats]);

  // Tick "Xs ago" every second
  useEffect(() => {
    const id = setInterval(() => setSecondsAgo((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Debounced stats refetch 800ms after a new txn arrives
  const txnCount = txns.length;
  useEffect(() => {
    if (txnCount === 0) return;
    const id = window.setTimeout(fetchStats, 800);
    return () => window.clearTimeout(id);
  }, [txnCount, fetchStats]);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="scan-line relative overflow-hidden rounded-lg border border-border bg-card p-6 shadow-inner-glow">
          <div className="skeleton-row mb-4 h-4 w-32 rounded" />
          <div className="skeleton-row h-64 w-full rounded" />
        </div>
      </div>
    );
  }

  if (!stats) {
    return (
      <EmptyState
        icon={Activity}
        title="No stats yet"
        description="Once transactions start flowing, metrics will appear here."
      />
    );
  }

  const positive = stats.volumeChangePct >= 0;
  const txnDelta = stats.todayTxns - stats.yesterdayTxns;
  const rangeLabel = range === "24h" ? "24 hours" : range === "7d" ? "7 days" : "30 days";

  const updatedText = lastUpdated
    ? secondsAgo < 2
      ? "Updated just now"
      : `Updated ${secondsAgo}s ago`
    : "Fetching…";

  // 24h delta-strip computations (only shown for the 24h range)
  const chartSeries = stats.chartSeries ?? [];
  const showDeltaStrip = range === "24h" && chartSeries.length > 0;
  const lastBucket = chartSeries[chartSeries.length - 1];
  const prevBucket = chartSeries[chartSeries.length - 2];
  const lastHourVolume = lastBucket
    ? (lastBucket.bKash ?? 0) + (lastBucket.Nagad ?? 0)
    : 0;
  const prevHourVolume = prevBucket
    ? (prevBucket.bKash ?? 0) + (prevBucket.Nagad ?? 0)
    : 0;
  const lastHourVolumeDeltaPct =
    prevHourVolume > 0
      ? ((lastHourVolume - prevHourVolume) / prevHourVolume) * 100
      : null;
  // Last-hour count derived from the in-memory txn cache
  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  const lastHourCount = txns.filter(
    (t) => new Date(t.createdAt).getTime() >= oneHourAgo,
  ).length;
  const avgPerHourToday = stats.todayTxns > 0 ? stats.todayTxns / 24 : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground section-heading-accent">
            Realtime overview
          </h2>
          <p className="text-sm text-muted-foreground">
            Last {rangeLabel} · refreshed every 30s
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Date range selector */}
          <div className="flex items-center rounded-md border border-border bg-card p-0.5">
            {(["24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors ${
                  range === r
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          {/* Live last-updated indicator — click to refresh */}
          <button
            type="button"
            onClick={() => fetchStats()}
            title="Click to refresh now"
            className="group flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-[10px] text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
          >
            <span className="relative inline-flex size-1.5">
              {realtimeConnected ? (
                <span className="absolute inline-flex size-full rounded-full bg-success animate-ping-soft" />
              ) : null}
              <span
                className={`relative inline-flex size-1.5 rounded-full ${
                  realtimeConnected ? "bg-success" : "bg-error"
                }`}
              />
            </span>
            <span
              className={realtimeConnected ? "text-success" : "text-error"}
            >
              {realtimeConnected ? "Live" : "Offline"}
            </span>
            <span className="text-muted-foreground/70">·</span>
            <span className="text-mono">{updatedText}</span>
            <RefreshCw
              className={`size-3 text-muted-foreground transition-all ${
                fetching
                  ? "animate-spin opacity-100"
                  : "opacity-50 group-hover:opacity-100"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          icon={DollarSign}
          label="Total Volume (24h)"
          value={stats.totalVolume}
          format={bdtFmt}
          accent="#22C55E"
          valueChanged={volumeChanged}
          subtitle={
            <span
              className={`inline-flex items-center gap-1 ${positive ? "text-success" : "text-error"}`}
            >
              {positive ? (
                <ArrowUpRight className="size-3" />
              ) : (
                <ArrowDownRight className="size-3" />
              )}
              {positive ? "+" : ""}
              {stats.volumeChangePct.toFixed(1)}% vs yesterday
            </span>
          }
          delay={0}
        />
        <MetricCard
          icon={TrendingUp}
          label="Today's Txns"
          value={stats.todayTxns}
          format={numFmt}
          accent="#E2136E"
          valueChanged={todayTxnsChanged}
          subtitle={
            <span
              className={`inline-flex items-center gap-1 ${txnDelta >= 0 ? "text-success" : "text-error"}`}
            >
              {txnDelta >= 0 ? (
                <ArrowUpRight className="size-3" />
              ) : (
                <ArrowDownRight className="size-3" />
              )}
              vs yesterday: {formatNumber(stats.yesterdayTxns)}
            </span>
          }
          delay={0.05}
        />
        <MetricCard
          icon={Smartphone}
          label="Active Devices"
          value={stats.activeDevices}
          format={(n) => `${Math.round(n)} / ${stats.pairedDevices}`}
          accent="#3B82F6"
          valueChanged={activeDevicesChanged}
          subtitle={
            <span className="inline-flex items-center gap-1.5 text-success">
              <span className="size-1.5 rounded-full bg-success animate-pulse-ring" />
              Live
            </span>
          }
          delay={0.1}
        />
        <MetricCard
          icon={Activity}
          label="Success Rate"
          value={stats.successRate}
          format={(n) => `${n.toFixed(2)}%`}
          accent="#EAB308"
          valueChanged={successRateChanged}
          subtitle={<span>Last 30 days</span>}
          delay={0.15}
        />
      </div>

      {/* Live activity ticker — between metric cards and chart row */}
      <LiveActivityTicker txns={txns} />

      {/* Chart + recent transactions side-by-side on xl */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Chart */}
        <div
          className={`rounded-lg border bg-card p-6 shadow-inner-glow transition-colors duration-300 xl:col-span-2 ${
            chartFlash
              ? "border-success/40 bg-success/5"
              : "border-border"
          }`}
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {range === "24h" ? "24h" : range === "7d" ? "7-day" : "30-day"} volume by platform
              </h3>
              <p className="text-xs text-muted-foreground">
                Net amount per {range === "24h" ? "hour" : "day"}, split by bKash &amp; Nagad
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <AnimatePresence>
                {chartFlash ? (
                  <motion.span
                    key="chart-updated"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                    className="inline-flex items-center gap-1 rounded border border-success/30 bg-success/10 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-success"
                  >
                    <span className="size-1 rounded-full bg-success" />
                    Updated
                  </motion.span>
                ) : null}
              </AnimatePresence>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[color:var(--bkash)]" />
                <span className="text-muted-foreground">bKash</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[color:var(--nagad)]" />
                <span className="text-muted-foreground">Nagad</span>
              </span>
            </div>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={stats.chartSeries}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <defs>
                  <linearGradient id="bkashGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E2136E" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#E2136E" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="nagadGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F37021" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#F37021" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#222222"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="hour"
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
                  tickFormatter={(v) => `৳${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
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
                  formatter={(v: number, name: string) => [formatBDT(v), name]}
                />
                <Area
                  type="monotone"
                  dataKey="bKash"
                  stroke="#E2136E"
                  strokeWidth={2}
                  fill="url(#bkashGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: "#E2136E" }}
                />
                <Area
                  type="monotone"
                  dataKey="Nagad"
                  stroke="#F37021"
                  strokeWidth={2}
                  fill="url(#nagadGrad)"
                  dot={false}
                  activeDot={{ r: 4, fill: "#F37021" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* 24h "since last refresh" delta strip — only for the 24h range */}
          {showDeltaStrip ? (
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
              <DeltaMini
                icon={DollarSign}
                label="Last hour volume"
                value={formatBDT(lastHourVolume)}
                delta={
                  lastHourVolumeDeltaPct === null
                    ? undefined
                    : `${lastHourVolumeDeltaPct >= 0 ? "+" : ""}${lastHourVolumeDeltaPct.toFixed(1)}%`
                }
                deltaSuffix="vs prev hr"
                tone={
                  lastHourVolumeDeltaPct === null
                    ? "muted"
                    : lastHourVolumeDeltaPct >= 0
                      ? "success"
                      : "error"
                }
              />
              <DeltaMini
                icon={Clock}
                label="Last hour count"
                value={formatNumber(lastHourCount)}
                hint="live cache"
                tone="muted"
              />
              <DeltaMini
                icon={Gauge}
                label="Avg per hour (today)"
                value={avgPerHourToday.toFixed(1)}
                hint="txns / hr"
                tone="muted"
              />
            </div>
          ) : null}
        </div>

        {/* Enhanced activity feed */}
        <EnhancedActivityFeed txns={txns} />
      </div>

      {/* Row 2.5: Transaction Volume Heatmap */}
      <TransactionHeatmap data={heatmapData} />

      {/* Row 2.6: Quick Actions Panel */}
      <QuickActionsPanel />

      {/* Row 3: Platform donut + Type breakdown + System health */}
      <div className="grid gap-4 xl:grid-cols-3">
        {/* Platform breakdown donut */}
        <div className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Platform split
              </h3>
              <p className="text-xs text-muted-foreground">
                Volume share · last {rangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-1 text-[10px] text-muted-foreground">
              <span className="live-dot size-1.5 rounded-full bg-info text-info" />
              Live
            </div>
          </div>
          {stats.platformBreakdown &&
          (stats.platformBreakdown.bKash.volume > 0 ||
            stats.platformBreakdown.Nagad.volume > 0) ? (
            <>
              <div className="relative h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        {
                          name: "bKash",
                          value: stats.platformBreakdown.bKash.volume,
                          color: "#E2136E",
                        },
                        {
                          name: "Nagad",
                          value: stats.platformBreakdown.Nagad.volume,
                          color: "#F37021",
                        },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={3}
                      stroke="none"
                    >
                      <Cell fill="#E2136E" />
                      <Cell fill="#F37021" />
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#1A1A1A",
                        border: "1px solid #222222",
                        borderRadius: "8px",
                        color: "#F5F5F5",
                        fontSize: "12px",
                        fontFamily: "var(--font-geist-mono)",
                      }}
                      formatter={(v: number, name: string) => [formatBDT(v), name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Total
                  </span>
                  <span className="text-mono text-lg font-semibold text-foreground">
                    {formatBDT(
                      stats.platformBreakdown.bKash.volume +
                        stats.platformBreakdown.Nagad.volume,
                    )}
                  </span>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {[
                  {
                    name: "bKash",
                    ...stats.platformBreakdown.bKash,
                    color: "#E2136E",
                  },
                  {
                    name: "Nagad",
                    ...stats.platformBreakdown.Nagad,
                    color: "#F37021",
                  },
                ].map((p) => {
                  const total =
                    stats.platformBreakdown!.bKash.volume +
                    stats.platformBreakdown!.Nagad.volume;
                  const pct = total > 0 ? (p.volume / total) * 100 : 0;
                  return (
                    <div
                      key={p.name}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="size-2 rounded-full"
                          style={{ background: p.color }}
                        />
                        <span className="text-muted-foreground">{p.name}</span>
                      </span>
                      <span className="text-mono text-foreground">
                        {pct.toFixed(1)}% · {p.count} txn
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex h-[180px] items-center justify-center text-xs text-muted-foreground">
              No volume in last 24h
            </div>
          )}
        </div>

        {/* Transaction type breakdown */}
        <div className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Transaction types
              </h3>
              <p className="text-xs text-muted-foreground">
                By count · last {rangeLabel}
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2 py-1 text-[10px] text-muted-foreground">
              <span className="live-dot size-1.5 rounded-full bg-warning text-warning" />
              Live
            </div>
          </div>
          {stats.typeBreakdown && stats.typeBreakdown.length > 0 ? (
            <div className="space-y-3">
              {stats.typeBreakdown.map((t, i) => {
                const maxCount = Math.max(
                  ...stats.typeBreakdown.map((x) => x.count),
                );
                const pct = maxCount > 0 ? (t.count / maxCount) * 100 : 0;
                const typeColors: Record<string, string> = {
                  CASH_IN: "#22C55E",
                  PAYMENT: "#3B82F6",
                  SEND_MONEY: "#EAB308",
                  CASH_OUT: "#F37021",
                };
                const color = typeColors[t.type] || "#888888";
                return (
                  <motion.div
                    key={t.type}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: i * 0.06 }}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="size-2 rounded-sm"
                          style={{ background: color }}
                        />
                        <span className="font-medium text-foreground">
                          {t.type.replace("_", " ")}
                        </span>
                      </span>
                      <span className="text-mono text-muted-foreground">
                        {t.count} · {formatBDT(t.volume)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.5, delay: i * 0.06 + 0.1 }}
                        className="h-full rounded-full"
                        style={{ background: color }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="flex h-[180px] items-center justify-center text-xs text-muted-foreground">
              No transactions in last 24h
            </div>
          )}
          {/* Status legend */}
          {stats.statusBreakdown && stats.statusBreakdown.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <p className="mb-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                Status distribution
              </p>
              <div className="flex flex-wrap gap-2">
                {stats.statusBreakdown.map((s) => {
                  const colors: Record<string, string> = {
                    VERIFIED: "border-success/30 bg-success/10 text-success",
                    PENDING: "border-warning/30 bg-warning/10 text-warning",
                    FAILED: "border-error/30 bg-error/10 text-error",
                    DISPUTED: "border-info/30 bg-info/10 text-info",
                    REFUNDED:
                      "border-border bg-secondary text-muted-foreground",
                  };
                  return (
                    <span
                      key={s.status}
                      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${colors[s.status] || "border-border bg-secondary text-muted-foreground"}`}
                    >
                      {s.status} · {s.count}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* System health panel */}
        <SystemHealthPanel stats={stats} />
      </div>
    </div>
  );
}

function SystemHealthPanel({ stats }: { stats: OverviewStats }) {
  const realtimeConnected = useAppStore((s) => s.realtimeConnected);
  const txns = useTransactionStore((s) => s.transactions);

  const healthItems = [
    {
      icon: Wifi,
      label: "Realtime feed",
      value: realtimeConnected ? "Connected" : "Offline",
      status: realtimeConnected ? "ok" : "error",
      detail: realtimeConnected
        ? `${io_client_count_hint()} socket link`
        : "Reconnecting…",
    },
    {
      icon: Server,
      label: "Active devices",
      value: `${stats.activeDevices} / ${stats.pairedDevices}`,
      status: stats.activeDevices > 0 ? "ok" : "warning",
      detail: `${stats.pairedDevices - stats.activeDevices} inactive`,
    },
    {
      icon: Database,
      label: "Transactions tracked",
      value: formatNumber(txns.length),
      status: "ok",
      detail: "In-memory cache",
    },
    {
      icon: ShieldCheck,
      label: "Success rate",
      value: `${stats.successRate.toFixed(1)}%`,
      status: stats.successRate >= 95 ? "ok" : stats.successRate >= 80 ? "warning" : "error",
      detail: "Last 30 days",
    },
    {
      icon: Zap,
      label: "Today's volume",
      value: formatBDT(stats.todayVolume),
      status: "ok",
      detail: `${stats.todayTxns} transactions`,
    },
  ];

  const statusColors: Record<string, string> = {
    ok: "text-success",
    warning: "text-warning",
    error: "text-error",
  };
  const statusDot: Record<string, string> = {
    ok: "bg-success",
    warning: "bg-warning",
    error: "bg-error",
  };

  return (
    <div className="gradient-border-card rounded-lg border border-border bg-card p-6 shadow-inner-glow">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            System health
          </h3>
          <p className="text-xs text-muted-foreground">
            Gateway status overview
          </p>
        </div>
        <span className="relative inline-flex size-2">
          {realtimeConnected && (
            <span className="absolute inline-flex size-full rounded-full bg-success animate-ping-soft" />
          )}
          <span
            className={`relative inline-flex size-2 rounded-full ${realtimeConnected ? "bg-success" : "bg-error"}`}
          />
        </span>
      </div>
      <div className="space-y-3">
        {healthItems.map((item, i) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.05 }}
            className="flex items-center gap-3 rounded-md border border-border/50 bg-secondary/20 px-3 py-2"
          >
            <div className="rounded-md bg-secondary p-1.5 text-muted-foreground">
              <item.icon className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  {item.label}
                </span>
                <span className="text-mono text-xs font-medium text-foreground">
                  {item.value}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`size-1.5 rounded-full ${statusDot[item.status]}`}
                />
                <span className={`text-[10px] ${statusColors[item.status]}`}>
                  {item.detail}
                </span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Hint text for the realtime connection. */
function io_client_count_hint(): string {
  return "1 active";
}
