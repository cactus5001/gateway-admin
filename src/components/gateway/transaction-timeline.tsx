"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Loader2,
  RefreshCw,
  Server,
  Smartphone,
  Undo2,
  User,
  Webhook,
  XCircle,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDateTime, timeAgo } from "@/lib/format";

/* ------------------------------------------------------------------ *
 * Types (mirrors the API response)
 * ------------------------------------------------------------------ */

type TimelineType =
  | "parsed"
  | "created"
  | "status_change"
  | "webhook"
  | "audit"
  | "refund"
  | "dispute";

type TimelineSeverity = "info" | "success" | "warning" | "error";

interface TimelineMetadataItem {
  key: string;
  value: string;
}

interface TimelineEvent {
  id: string;
  timestamp: string;
  type: TimelineType;
  label: string;
  description: string;
  severity: TimelineSeverity;
  actor: string;
  metadata: TimelineMetadataItem[];
}

/* ------------------------------------------------------------------ *
 * Status Flow Diagram (horizontal chips)
 * ------------------------------------------------------------------ */

type TxnStatus =
  | "PENDING"
  | "VERIFIED"
  | "FAILED"
  | "DISPUTED"
  | "REFUNDED";

const FLOW: Array<{
  status: TxnStatus;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { status: "PENDING", label: "Pending", icon: Clock },
  { status: "VERIFIED", label: "Verified", icon: CheckCircle2 },
  { status: "REFUNDED", label: "Refunded", icon: Undo2 },
  { status: "DISPUTED", label: "Disputed", icon: AlertTriangle },
  { status: "FAILED", label: "Failed", icon: XCircle },
];

// Order index used to decide which chips are "past" vs "future" vs "current".
const ORDER: Record<TxnStatus, number> = {
  PENDING: 0,
  VERIFIED: 1,
  REFUNDED: 2,
  DISPUTED: 2,
  FAILED: 2,
};

export function StatusFlowDiagram({ current }: { current: TxnStatus }) {
  const currentIdx = ORDER[current];
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-thin pb-1">
      {FLOW.map((node, i) => {
        const nodeIdx = ORDER[node.status];
        const isCurrent = node.status === current;
        const isPast = nodeIdx < currentIdx;
        const isFuture = nodeIdx > currentIdx && !isCurrent;
        // For terminal nodes (REFUNDED/DISPUTED/FAILED) that aren't current,
        // they're "alternative" outcomes — render dimmed.
        const Icon = node.icon;
        return (
          <div key={node.status} className="flex items-center gap-1.5">
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                isCurrent &&
                  "border-success/30 bg-success/15 text-success ring-1 ring-success/20",
                isPast &&
                  !isCurrent &&
                  "border-border bg-secondary/40 text-muted-foreground",
                isFuture &&
                  !isCurrent &&
                  "border-border/60 bg-secondary/20 text-muted-foreground/50",
              )}
              title={
                isCurrent
                  ? "Current status"
                  : isPast
                    ? "Past status"
                    : "Possible terminal state"
              }
            >
              <Icon className="size-3.5" />
              <span className="uppercase tracking-wide">{node.label}</span>
              {isCurrent && (
                <span className="ml-0.5 size-1.5 rounded-full bg-success animate-soft-pulse" />
              )}
            </div>
            {i < FLOW.length - 1 && (
              <ChevronRight
                className={cn(
                  "size-3 shrink-0",
                  isPast ? "text-muted-foreground/60" : "text-muted-foreground/30",
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Webhook mini sub-timeline
 * ------------------------------------------------------------------ */

interface WebhookAttemptDot {
  index: number; // 1-based
  timestamp: string | null;
  ok: boolean;
  isLatest: boolean;
}

export function WebhookSubTimeline({
  attempts,
  lastAttemptAt,
  delivered,
  responseCode,
}: {
  attempts: number;
  lastAttemptAt: string | null;
  delivered: boolean;
  responseCode: number | null;
}) {
  if (attempts <= 0) {
    return null;
  }
  // We don't have individual timestamps per attempt in the schema, so we
  // synthesize a horizontal mini-timeline: each dot is a numbered attempt,
  // with the rightmost dot representing the latest (using `lastAttemptAt`).
  // The earlier dots are dimmed (we don't have exact timestamps for them).
  const dots: WebhookAttemptDot[] = Array.from({ length: attempts }).map(
    (_, i) => {
      const isLatest = i === attempts - 1;
      return {
        index: i + 1,
        timestamp: isLatest ? lastAttemptAt : null,
        ok: isLatest ? delivered : true,
        isLatest,
      };
    },
  );

  return (
    <div className="mt-3 border-t border-border/60 pt-3">
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Webhook className="size-3" />
        Delivery attempts
      </div>
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin">
        {dots.map((d) => (
          <div key={d.index} className="flex items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <div
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border text-[10px] font-semibold",
                  d.ok
                    ? "border-success/30 bg-success/10 text-success"
                    : "border-error/30 bg-error/10 text-error",
                  d.isLatest && "ring-2 ring-success/20",
                )}
                title={
                  d.timestamp
                    ? `Attempt ${d.index} · ${formatDateTime(d.timestamp)}${
                        responseCode && d.isLatest ? ` · HTTP ${responseCode}` : ""
                      }`
                    : `Attempt ${d.index}`
                }
              >
                {d.index}
              </div>
              <span className="text-mono text-[9px] text-muted-foreground">
                {d.timestamp ? timeAgo(d.timestamp) : "—"}
              </span>
            </div>
            {d.index < dots.length && (
              <div
                className={cn(
                  "h-px w-4",
                  d.ok ? "bg-success/30" : "bg-error/30",
                )}
              />
            )}
          </div>
        ))}
      </div>
      {attempts > 0 && !delivered && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Latest attempt {lastAttemptAt ? `· ${timeAgo(lastAttemptAt)}` : ""}
          {responseCode ? ` · HTTP ${responseCode}` : ""} · not yet delivered
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Main timeline (vertical rail)
 * ------------------------------------------------------------------ */

export interface MerchantContext {
  hasKey: boolean;
  hasWebhook: boolean;
  keyLabel: string | null;
  webhookUrl: string | null;
}

interface TransactionTimelineProps {
  txnId: string;
  /** Bump this to force a refetch (e.g. after a status change). */
  refreshKey: number;
  /** Called once when the timeline data loads, with merchant context. */
  onMerchantContext?: (ctx: MerchantContext) => void;
}

const SEVERITY_NODE_STYLES: Record<TimelineSeverity, string> = {
  info: "bg-muted-foreground/40 border-muted-foreground/60",
  success: "bg-success border-success",
  warning: "bg-warning border-warning",
  error: "bg-error border-error",
};

const SEVERITY_GLOW: Record<TimelineSeverity, string> = {
  info: "rgba(136, 136, 136, 0.18)",
  success: "rgba(34, 197, 94, 0.20)",
  warning: "rgba(234, 179, 8, 0.20)",
  error: "rgba(239, 68, 68, 0.20)",
};

const TYPE_ICON: Record<TimelineType, React.ComponentType<{ className?: string }>> = {
  parsed: Smartphone,
  created: Clock,
  status_change: Activity,
  webhook: Webhook,
  audit: Activity,
  refund: Undo2,
  dispute: AlertTriangle,
};

function actorIcon(actor: string): React.ComponentType<{ className?: string }> {
  if (actor === "system") return Server;
  if (actor === "merchant") return Webhook;
  return User;
}

export function TransactionTimeline({
  txnId,
  refreshKey,
  onMerchantContext,
}: TransactionTimelineProps) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Keep the latest onMerchantContext callback in a ref so the fetch effect
  // doesn't re-run when the parent re-renders (which would cause a loop).
  const ctxCbRef = useRef(onMerchantContext);
  useEffect(() => {
    ctxCbRef.current = onMerchantContext;
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/transactions/${txnId}/timeline`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to load timeline.");
        setError(true);
        setEvents([]);
        return;
      }
      setEvents(Array.isArray(json.timeline) ? json.timeline : []);
      const cb = ctxCbRef.current;
      if (cb && json.merchant) {
        cb(json.merchant as MerchantContext);
      }
    } catch {
      toast.error("Network error loading timeline.");
      setError(true);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [txnId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-md border border-border bg-secondary/20 py-8 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        Loading timeline…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-error/30 bg-error/5 py-6 text-center">
        <p className="text-xs text-error">Failed to load timeline.</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="size-3" />
          Retry
        </Button>
      </div>
    );
  }

  if (!events || events.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-xs text-muted-foreground">
        <Activity className="size-3.5" />
        No lifecycle events recorded yet.
      </div>
    );
  }

  // The most recent event (last in the sorted-ascending array) is the "live" one.
  const latestId = events[events.length - 1]?.id;

  return (
    <div className="relative pl-1">
      {/* Vertical rail */}
      <div
        aria-hidden
        className="absolute bottom-2 left-[11px] top-2 w-px bg-gradient-to-b from-border via-border to-border/20"
      />
      <AnimatePresence initial={false}>
        {events.map((ev, i) => {
          const Icon = TYPE_ICON[ev.type];
          const ActorIcon = actorIcon(ev.actor);
          const isLatest = ev.id === latestId;
          return (
            <motion.div
              key={ev.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, delay: i * 0.05, ease: "easeOut" }}
              className={cn(
                "relative mb-2.5 flex gap-3 rounded-md border px-3 py-2.5 transition-colors last:mb-0",
                isLatest
                  ? "border-success/30 bg-success/5"
                  : "border-transparent hover:border-border hover:bg-secondary/20",
              )}
            >
              {/* Node */}
              <div className="relative flex shrink-0 flex-col items-center pt-0.5">
                <span
                  className={cn(
                    "relative z-10 size-3 rounded-full border-2",
                    SEVERITY_NODE_STYLES[ev.severity],
                    isLatest && "animate-soft-pulse",
                  )}
                  style={
                    isLatest
                      ? { boxShadow: `0 0 0 4px ${SEVERITY_GLOW[ev.severity]}` }
                      : undefined
                  }
                />
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">
                {/* Top row: label + actor badge + timestamp */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate text-sm font-medium text-foreground">
                      {ev.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="border-border/60 bg-secondary/40 px-1.5 py-0 text-[10px] text-muted-foreground"
                    >
                      <ActorIcon className="size-2.5" />
                      {ev.actor}
                    </Badge>
                    <div className="flex flex-col items-end leading-tight">
                      <span
                        className="text-mono text-[10px] text-muted-foreground"
                        title={formatDateTime(ev.timestamp)}
                      >
                        {formatDateTime(ev.timestamp)}
                      </span>
                      <span className="text-[9px] text-muted-foreground/60">
                        ({timeAgo(ev.timestamp)})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {ev.description}
                </p>

                {/* Metadata grid */}
                {ev.metadata.length > 0 && (
                  <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1">
                    {ev.metadata.slice(0, 4).map((m, idx) => (
                      <div
                        key={`${ev.id}-meta-${idx}`}
                        className="flex flex-col"
                      >
                        <span className="text-[9px] uppercase tracking-wider text-muted-foreground/60">
                          {m.key}
                        </span>
                        <span className="truncate text-xs text-foreground/90">
                          {m.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Latest event indicator */}
                {isLatest && (
                  <div className="mt-1.5 flex items-center gap-1 text-[9px] uppercase tracking-wider text-success/80">
                    <Zap className="size-2.5" />
                    Latest
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* Re-export severity styles for consumers if needed. */
export { SEVERITY_NODE_STYLES, SEVERITY_GLOW, TYPE_ICON };
