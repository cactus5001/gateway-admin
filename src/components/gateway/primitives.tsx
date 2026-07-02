"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { DeviceRow, TransactionRow } from "@/lib/stores/realtime-store";

/* ---------- Transaction status pills ---------- */
const TXN_STATUS_STYLES: Record<
  TransactionRow["status"],
  { className: string; label: string; dot: string }
> = {
  PENDING: {
    className: "border-warning/30 bg-warning/10 text-warning",
    label: "Pending",
    dot: "bg-warning",
  },
  VERIFIED: {
    className: "border-success/30 bg-success/10 text-success",
    label: "Verified",
    dot: "bg-success",
  },
  FAILED: {
    className: "border-error/30 bg-error/10 text-error",
    label: "Failed",
    dot: "bg-error",
  },
  DISPUTED: {
    className: "border-info/30 bg-info/10 text-info",
    label: "Disputed",
    dot: "bg-info",
  },
  REFUNDED: {
    className: "border-border bg-secondary text-muted-foreground",
    label: "Refunded",
    dot: "bg-muted-foreground",
  },
};

export function TxnStatusBadge({ status }: { status: TransactionRow["status"] }) {
  const s = TXN_STATUS_STYLES[status];
  return (
    <Badge
      variant="outline"
      className={cn("rounded font-medium uppercase tracking-wide", s.className)}
    >
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </Badge>
  );
}

/* ---------- Platform pills ---------- */
export function PlatformPill({
  platform,
  className,
}: {
  platform: "bKash" | "Nagad";
  className?: string;
}) {
  const isBkash = platform === "bKash";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-semibold",
        isBkash
          ? "bg-[color:var(--bkash)]/12 text-[color:var(--bkash)] border border-[color:var(--bkash)]/30"
          : "bg-[color:var(--nagad)]/12 text-[color:var(--nagad)] border border-[color:var(--nagad)]/30",
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          isBkash ? "bg-[color:var(--bkash)]" : "bg-[color:var(--nagad)]",
        )}
      />
      {platform}
    </span>
  );
}

/* ---------- Device status helpers ---------- */
export type DeviceLiveStatus = "ACTIVE" | "DEGRADED" | "INACTIVE" | "COMPROMISED";

export function computeDeviceStatus(
  device: Pick<DeviceRow, "lastHeartbeatAt" | "status">,
): DeviceLiveStatus {
  if (device.status === "COMPROMISED") return "COMPROMISED";
  if (!device.lastHeartbeatAt) return "INACTIVE";
  const diff = Date.now() - new Date(device.lastHeartbeatAt).getTime();
  if (diff < 45_000) return "ACTIVE";
  if (diff < 3 * 60_000) return "DEGRADED";
  return "INACTIVE";
}

const DEVICE_STATUS_STYLES: Record<
  DeviceLiveStatus,
  { className: string; label: string; dot: string; pulse?: string }
> = {
  ACTIVE: {
    className: "border-success/30 bg-success/10 text-success",
    label: "Active",
    dot: "bg-success",
    pulse: "animate-pulse-ring",
  },
  DEGRADED: {
    className: "border-warning/30 bg-warning/10 text-warning",
    label: "Degraded",
    dot: "bg-warning",
    pulse: "animate-pulse-ring-warning",
  },
  INACTIVE: {
    className: "border-error/30 bg-error/10 text-error",
    label: "Inactive",
    dot: "bg-error",
  },
  COMPROMISED: {
    className: "border-error/40 bg-error/15 text-error",
    label: "Compromised",
    dot: "bg-error",
    pulse: "animate-pulse-ring-error",
  },
};

export function DeviceStatusBadge({
  status,
  className,
}: {
  status: DeviceLiveStatus;
  className?: string;
}) {
  const s = DEVICE_STATUS_STYLES[status];
  return (
    <Badge
      variant="outline"
      className={cn("rounded uppercase tracking-wide", s.className, className)}
    >
      <span className={cn("relative size-2 rounded-full", s.dot, s.pulse)} />
      {s.label}
    </Badge>
  );
}

/* ---------- Live / offline pill ---------- */
export function LivePill({ connected }: { connected: boolean }) {
  return (
    <span
      className={cn(
        "chip-lift inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
        connected
          ? "border-success/30 bg-success/10 text-success badge-shimmer"
          : "border-border bg-secondary text-muted-foreground",
      )}
      title={
        connected
          ? "Realtime channel connected"
          : "Realtime channel disconnected — data may be stale"
      }
    >
      <span className="relative inline-flex size-2">
        <span
          className={cn(
            "absolute inline-flex size-full rounded-full",
            connected
              ? "bg-success/70 animate-ping-soft"
              : "bg-muted-foreground/50",
          )}
        />
        <span
          className={cn(
            "relative inline-flex size-2 rounded-full",
            connected
              ? "bg-success status-dot-pulse"
              : "bg-muted-foreground",
          )}
        />
      </span>
      {connected ? "Live" : "Offline"}
    </span>
  );
}

/* ---------- Empty state ---------- */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  tone = "info",
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  tone?: "info" | "success" | "warning" | "error";
}) {
  const toneClass = {
    info: "bg-info/5 text-info ring-info/20",
    success: "bg-success/5 text-success ring-success/20",
    warning: "bg-warning/5 text-warning ring-warning/20",
    error: "bg-error/5 text-error ring-error/20",
  }[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "grid-pattern-bg relative flex flex-col items-center justify-center gap-4 overflow-hidden rounded-lg border border-dashed border-border bg-card/30 px-6 py-16 text-center",
        className,
      )}
    >
      {/* Soft radial glow behind the icon */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[24%] size-40 -translate-x-1/2 rounded-full bg-info/5 blur-2xl"
      />
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.3, type: "spring", stiffness: 200 }}
        className={cn(
          "relative flex size-12 items-center justify-center rounded-xl ring-1",
          toneClass,
        )}
      >
        <Icon className="size-5" />
      </motion.div>
      <div className="relative">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && (
          <p className="mt-1.5 max-w-sm text-xs text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="relative mt-1">{action}</div>}
    </motion.div>
  );
}

/* ---------- Inline skeleton blocks ---------- */
export function SkeletonRow({
  cols = 6,
  rowIndex = 0,
}: {
  cols?: number;
  rowIndex?: number;
}) {
  // Negative delay = staggered phase offset on the infinite animation
  const delay = `-${Math.min(rowIndex * 0.18, 1.2)}s`;
  return (
    <div
      className="grid gap-4 px-4 py-3"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: cols }).map((_, i) => (
        <div
          key={i}
          className="skeleton-row h-4 rounded"
          style={{
            width: `${60 + (i % 3) * 12}%`,
            animationDelay: delay,
          }}
        />
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "scan-line relative overflow-hidden rounded-lg border border-border bg-card p-6 shadow-inner-glow",
        className,
      )}
    >
      <div className="skeleton-row h-4 w-24 rounded" />
      <div className="skeleton-row mt-4 h-8 w-36 rounded" />
      <div className="skeleton-row mt-2 h-3 w-28 rounded" />
    </div>
  );
}
