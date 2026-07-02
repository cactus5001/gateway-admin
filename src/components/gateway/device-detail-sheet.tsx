"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cpu,
  DollarSign,
  Hash,
  Link2,
  Loader2,
  Radio,
  Receipt,
  Shield,
  ShieldAlert,
  ShieldX,
  Smartphone,
  Trash2,
  Wifi,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DeviceStatusBadge,
  PlatformPill,
  TxnStatusBadge,
  computeDeviceStatus,
} from "./primitives";
import {
  useDeviceStore,
  type DeviceRow,
} from "@/lib/stores/realtime-store";
import { useAppStore } from "@/lib/stores/app-store";
import {
  formatBDT,
  formatDateTime,
  formatNumber,
  timeAgo,
} from "@/lib/format";

interface RecentTxn {
  id: string;
  platform: "bKash" | "Nagad";
  transactionType: string;
  senderNumber: string;
  grossAmount: number;
  cashoutCharge: number;
  netAmount: number;
  transactionId: string;
  status: "PENDING" | "VERIFIED" | "FAILED" | "DISPUTED" | "REFUNDED";
  captureMethod: "SMS" | "NOTIFICATION";
  createdAt: string;
  webhookDelivered: boolean;
}

interface HeartbeatPoint {
  hour: string;
  count: number;
}

interface HeartbeatEvent {
  createdAt: string;
  action: string;
  severity: string;
}

interface DeviceDetail {
  device: {
    id: string;
    deviceName: string;
    deviceModel: string | null;
    androidVersion: string | null;
    appVersion: string | null;
    ipAddress: string | null;
    isPaired: boolean;
    isActive: boolean;
    status: string;
    lastHeartbeatAt: string | null;
    heartbeatIntervalSeconds: number;
    consecutiveMissedHeartbeats: number;
    registeredAt: string;
    pairedAt: string | null;
  };
  summary: {
    totalTxns: number;
    todayTxns: number;
    last7dTxns: number;
    totalVolume: number;
    last7dVolume: number;
  };
  recentTxns: RecentTxn[];
  heartbeatSeries: HeartbeatPoint[];
  heartbeatEvents: HeartbeatEvent[];
}

interface DeviceDetailSheetProps {
  deviceId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRevoke?: (id: string) => void;
}

export function DeviceDetailSheet({
  deviceId,
  open,
  onOpenChange,
  onRevoke,
}: DeviceDetailSheetProps) {
  const [detail, setDetail] = useState<DeviceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const setView = useAppStore((s) => s.setView);
  const setPendingTxnDeviceId = useAppStore((s) => s.setPendingTxnDeviceId);

  // Also track the device from the store for live status updates
  const storeDevice = useDeviceStore((s) =>
    deviceId ? s.devices.find((d) => d.id === deviceId) ?? null : null,
  );

  const fetchDetail = useCallback(async () => {
    if (!deviceId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/devices/${deviceId}/detail`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      setDetail(json);
    } catch {
      /* swallow */
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    if (open && deviceId) {
      fetchDetail();
    }
  }, [open, deviceId, fetchDetail]);

  // Reset state when sheet closes
  useEffect(() => {
    if (!open) {
      setDetail(null);
      setBusy(false);
    }
  }, [open]);

  const copyDeepLink = useCallback(() => {
    if (!deviceId) return;
    const url = `${window.location.origin}${window.location.pathname}#device/${deviceId}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Deep link copied to clipboard."))
      .catch(() => toast.error("Copy failed."));
  }, [deviceId]);

  async function sendHeartbeat() {
    if (!deviceId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/simulate/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Heartbeat failed.");
        return;
      }
      toast.success("Heartbeat sent.");
      // Refetch to update the chart
      fetchDetail();
    } catch {
      toast.error("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: "ACTIVE" | "INACTIVE" | "COMPROMISED") {
    if (!deviceId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/devices/${deviceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: status === "ACTIVE",
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Status update failed.");
        return;
      }
      toast.success(`Device marked ${status.toLowerCase()}.`);
      fetchDetail();
    } catch {
      toast.error("Network error.");
    } finally {
      setBusy(false);
    }
  }

  // Use store device for live status if available, fall back to detail
  const liveDevice = storeDevice ?? detail?.device ?? null;
  const liveStatus = liveDevice
    ? computeDeviceStatus({
        lastHeartbeatAt: liveDevice.lastHeartbeatAt,
        status: liveDevice.status as any,
      })
    : null;

  if (!deviceId || !liveDevice) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-xl md:max-w-2xl"
      >
        {/* Header */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex size-9 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                  <Smartphone className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <SheetTitle className="truncate text-base font-semibold text-foreground">
                      {liveDevice.deviceName}
                    </SheetTitle>
                    <button
                      onClick={copyDeepLink}
                      className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      aria-label="Copy deep link"
                      title="Copy deep link"
                    >
                      <Link2 className="size-3.5" />
                    </button>
                  </div>
                  <SheetDescription className="text-xs">
                    {liveDevice.deviceModel || "Unknown model"}
                  </SheetDescription>
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              {liveStatus && <DeviceStatusBadge status={liveStatus} />}
              <span className="text-mono text-[10px] text-muted-foreground">
                ID: {liveDevice.id.slice(-8)}
              </span>
            </div>
          </div>
        </SheetHeader>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto scrollbar-thin px-6 py-5">
          {loading && !detail ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 animate-shimmer rounded-md"
                  />
                ))}
              </div>
              <div className="h-40 animate-shimmer rounded-md" />
            </div>
          ) : !detail ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <AlertTriangle className="size-5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                Failed to load device details.
              </p>
            </div>
          ) : (
            <>
              {/* Summary stat cards */}
              <section>
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Activity className="size-3" />
                  Summary
                </h3>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard
                    icon={<Receipt className="size-3.5" />}
                    label="Total txns"
                    value={formatNumber(detail.summary.totalTxns)}
                    sub="all-time"
                  />
                  <StatCard
                    icon={<Calendar className="size-3.5" />}
                    label="Today"
                    value={formatNumber(detail.summary.todayTxns)}
                    sub="since midnight"
                  />
                  <StatCard
                    icon={<DollarSign className="size-3.5" />}
                    label="Volume"
                    value={formatBDT(detail.summary.totalVolume)}
                    sub="verified total"
                  />
                  <StatCard
                    icon={<Activity className="size-3.5" />}
                    label="7d volume"
                    value={formatBDT(detail.summary.last7dVolume)}
                    sub="last 7 days"
                  />
                </div>
              </section>

              {/* Heartbeat chart */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Wifi className="size-3" />
                    Heartbeat activity (24h)
                  </h3>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-1.5 rounded-full bg-success" />
                      {detail.heartbeatSeries.filter((b) => b.count > 0).length}{" "}
                      active hours
                    </span>
                  </div>
                </div>
                <div className="rounded-md border border-border bg-secondary/20 p-4">
                  <div className="h-[140px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={detail.heartbeatSeries}
                        margin={{ top: 4, right: 4, bottom: 0, left: -20 }}
                      >
                        <defs>
                          <linearGradient id="hbGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22C55E" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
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
                          tick={{ fill: "#888888", fontSize: 9 }}
                          tickLine={false}
                          axisLine={{ stroke: "#222222" }}
                          interval={3}
                        />
                        <YAxis
                          stroke="#404040"
                          tick={{ fill: "#888888", fontSize: 10 }}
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
                          }}
                          formatter={(v: number) => [`${v} pings`, "Heartbeats"]}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="#22C55E"
                          strokeWidth={2}
                          fill="url(#hbGrad)"
                          dot={false}
                          activeDot={{ r: 3, fill: "#22C55E" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              {/* Device info grid */}
              <section>
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Cpu className="size-3" />
                  Device information
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <DetailField
                    icon={<Cpu className="size-3.5" />}
                    label="Android version"
                    value={liveDevice.androidVersion || "—"}
                  />
                  <DetailField
                    icon={<Smartphone className="size-3.5" />}
                    label="App version"
                    value={liveDevice.appVersion || "—"}
                  />
                  <DetailField
                    icon={<Wifi className="size-3.5" />}
                    label="IP address"
                    value={liveDevice.ipAddress || "—"}
                    mono
                  />
                  <DetailField
                    icon={<Activity className="size-3.5" />}
                    label="Heartbeat interval"
                    value={`${liveDevice.heartbeatIntervalSeconds}s`}
                    mono
                  />
                  <DetailField
                    icon={<Calendar className="size-3.5" />}
                    label="Registered"
                    value={timeAgo(liveDevice.registeredAt)}
                  />
                  <DetailField
                    icon={<CheckCircle2 className="size-3.5" />}
                    label="Paired"
                    value={
                      liveDevice.pairedAt
                        ? timeAgo(liveDevice.pairedAt)
                        : "Not paired"
                    }
                  />
                </div>
              </section>

              {/* Recent transactions */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Receipt className="size-3" />
                    Recent transactions ({detail.recentTxns.length})
                  </h3>
                  <button
                    onClick={() => {
                      setPendingTxnDeviceId(liveDevice.id);
                      onOpenChange(false);
                      setView("transactions");
                    }}
                    className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    View all
                    <ArrowRight className="size-3" />
                  </button>
                </div>
                <div className="max-h-64 space-y-1.5 overflow-y-auto scrollbar-thin">
                  {detail.recentTxns.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/20 py-6 text-center">
                      <Receipt className="size-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">
                        No transactions from this device yet.
                      </p>
                    </div>
                  ) : (
                    detail.recentTxns.map((t, i) => (
                      <motion.div
                        key={t.id}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: Math.min(i * 0.03, 0.3) }}
                        className="flex items-center gap-3 rounded-md border border-border bg-secondary/20 px-3 py-2 transition-colors hover:bg-secondary/40"
                      >
                        <PlatformPill platform={t.platform} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-mono text-[11px] text-foreground">
                            {t.transactionId}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {t.transactionType.replace("_", " ")} · {timeAgo(t.createdAt)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-mono text-xs font-medium text-foreground">
                            {formatBDT(t.netAmount)}
                          </div>
                          <TxnStatusBadge status={t.status} />
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="border-t border-border bg-card px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={sendHeartbeat}
              disabled={busy || !liveDevice.isPaired}
              className="text-success hover:bg-success/10"
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Radio className="size-3.5" />
              )}
              Ping heartbeat
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatus("ACTIVE")}
              disabled={busy || liveDevice.status === "ACTIVE"}
              className="text-success hover:bg-success/10"
            >
              <Shield className="size-3.5" />
              Activate
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStatus("COMPROMISED")}
              disabled={busy || liveDevice.status === "COMPROMISED"}
              className="text-error hover:bg-error/10"
            >
              <ShieldAlert className="size-3.5" />
              Mark compromised
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onRevoke?.(liveDevice.id);
              }}
              disabled={busy}
              className="ml-auto text-error hover:bg-error/10"
            >
              <Trash2 className="size-3.5" />
              Revoke
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-mono text-base font-semibold text-foreground">
        {value}
      </p>
      <p className="text-[9px] text-muted-foreground">{sub}</p>
    </div>
  );
}

function DetailField({
  icon,
  label,
  value,
  mono,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <p
        className={`mt-1 truncate text-sm text-foreground ${mono ? "text-mono" : ""}`}
        title={value}
      >
        {value}
      </p>
    </div>
  );
}
