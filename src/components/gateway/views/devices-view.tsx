"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Eye,
  Loader2,
  Plus,
  QrCode,
  Radio,
  Receipt,
  Smartphone,
  Trash2,
  Wifi,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DeviceStatusBadge,
  computeDeviceStatus,
  EmptyState,
} from "../primitives";
import { DeviceDetailSheet } from "../device-detail-sheet";
import {
  useDeviceStore,
  type DeviceRow,
} from "@/lib/stores/realtime-store";
import { useAppStore } from "@/lib/stores/app-store";
import { formatCountdown, formatNumber, timeAgo } from "@/lib/format";

function DeviceCard({
  device,
  onRevoke,
  onHeartbeat,
  onDetail,
  busyId,
}: {
  device: DeviceRow;
  onRevoke: (id: string) => void;
  onHeartbeat: (id: string) => void;
  onDetail: (id: string) => void;
  busyId: string | null;
}) {
  const now = useAppStore((s) => s.now);
  const setView = useAppStore((s) => s.setView);
  const setPendingTxnDeviceId = useAppStore((s) => s.setPendingTxnDeviceId);

  // recompute status every tick
  const liveStatus = computeDeviceStatus(device);
  void now; // dependency for re-render

  // Gradient color based on status
  const gradientColor = {
    ACTIVE: "var(--success)",
    DEGRADED: "var(--warning)",
    INACTIVE: "var(--error)",
    COMPROMISED: "var(--error)",
  }[liveStatus];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.25 }}
      className="gradient-top-border sheen-overlay card-hover-lift metric-card-hover gradient-border-card flex flex-col rounded-lg border border-border bg-card p-6 shadow-inner-glow"
      style={{ "--gradient-color": gradientColor } as React.CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-foreground">
            {device.deviceName}
          </h3>
          <p className="text-xs text-muted-foreground">
            {device.deviceModel || "Unknown model"}
          </p>
        </div>
        <div className={liveStatus === "ACTIVE" ? "pulse-subtle" : ""}>
          <DeviceStatusBadge status={liveStatus} />
        </div>
      </div>

      {/* Last seen with clock icon */}
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <Clock className="size-3" />
        <span>Last seen: {device.lastHeartbeatAt ? timeAgo(device.lastHeartbeatAt) : "never"}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Cpu className="size-3" />
          Android
        </div>
        <span className="text-mono text-foreground">
          {device.androidVersion || "—"}
        </span>

        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Smartphone className="size-3" />
          App
        </div>
        <span className="text-mono text-foreground">
          {device.appVersion || "—"}
        </span>

        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Wifi className="size-3" />
          IP
        </div>
        <span className="text-mono text-foreground">
          {device.ipAddress || "—"}
        </span>

        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Activity className="size-3" />
          Heartbeat
        </div>
        <span className="text-mono text-foreground">
          {device.lastHeartbeatAt ? timeAgo(device.lastHeartbeatAt) : "never"}
        </span>

        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Receipt className="size-3" />
          Today
        </div>
        <span className="text-mono text-foreground">
          {device.todayTxnCount} txn{device.todayTxnCount === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onDetail(device.id)}
        >
          <Eye className="size-3.5" />
          View Details
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setPendingTxnDeviceId(device.id);
            setView("transactions");
          }}
        >
          <Receipt className="size-3.5" />
          Transactions
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onHeartbeat(device.id)}
          disabled={busyId === device.id || !device.isPaired}
          className="text-success"
        >
          {busyId === device.id ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Radio className="size-3.5" />
          )}
          Heartbeat
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onRevoke(device.id)}
          className="ml-auto text-error hover:text-error"
        >
          <Trash2 className="size-3.5" />
          Revoke
        </Button>
      </div>
    </motion.div>
  );
}

export function DevicesView() {
  const devices = useDeviceStore((s) => s.devices);
  const setDevices = useDeviceStore((s) => s.setDevices);
  const upsertDevice = useDeviceStore((s) => s.upsertDevice);
  const removeDevice = useDeviceStore((s) => s.removeDevice);
  const now = useAppStore((s) => s.now);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  // Add device dialog state
  const [newName, setNewName] = useState("");
  const [newModel, setNewModel] = useState("");
  const [creating, setCreating] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<any>(null);
  const [qrExpiresIn, setQrExpiresIn] = useState(0);
  const [pairedConfirmId, setPairedConfirmId] = useState<string | null>(null);

  // Revoke dialog
  const [revokeId, setRevokeId] = useState<string | null>(null);

  // Device detail sheet
  const [detailDeviceId, setDetailDeviceId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Listen for deep-link open requests (from URL hash #device/<id>)
  useEffect(() => {
    function handler(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      if (id) {
        setDetailDeviceId(id);
        setDetailOpen(true);
      }
    }
    window.addEventListener("gw:open-device-detail", handler);
    return () => window.removeEventListener("gw:open-device-detail", handler);
  }, []);

  // Show raw JSON collapsible
  const [showJson, setShowJson] = useState(false);

  const fetchDevices = useCallback(async () => {
    try {
      const res = await fetch("/api/devices", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setDevices(json.devices || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [setDevices]);

  useEffect(() => {
    fetchDevices();
  }, [fetchDevices]);

  // Countdown timer for QR modal
  useEffect(() => {
    if (!qrExpiresIn || !addOpen) return;
    if (qrExpiresIn <= 0) return;
    const id = setTimeout(
      () => setQrExpiresIn((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearTimeout(id);
  }, [qrExpiresIn, addOpen]);

  // Watch device store for pairing confirmation when modal open + has qrPayload
  useEffect(() => {
    if (!addOpen || !qrPayload) return;
    const paired = devices.find(
      (d) => d.id === qrPayload.device_id && d.isPaired,
    );
    if (paired) {
      setPairedConfirmId(paired.id);
    }
  }, [devices, addOpen, qrPayload]);

  async function createDevice() {
    if (!newName.trim()) {
      toast.error("Device name is required.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceName: newName,
          deviceModel: newModel || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not create device.");
        return;
      }
      upsertDevice({ ...json.device, todayTxnCount: 0 });
      const dataUrl = await QRCode.toDataURL(JSON.stringify(json.qrPayload), {
        margin: 1,
        width: 256,
        color: { dark: "#0A0A0A", light: "#FFFFFF" },
      });
      setQrDataUrl(dataUrl);
      setQrPayload(json.qrPayload);
      setQrExpiresIn(json.expiresInSeconds || 600);
      setPairedConfirmId(null);
      toast.success("Device registered. Scan the QR to pair.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to create device.");
    } finally {
      setCreating(false);
    }
  }

  async function simulatePairing() {
    if (!qrPayload) return;
    setBusyId(qrPayload.device_id);
    try {
      const res = await fetch("/api/simulate/device-pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: qrPayload.device_id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Pairing simulation failed.");
        return;
      }
      toast.success("Pairing simulated. Device is now ACTIVE.");
      // Realtime event will update store; also flip UI immediately.
      setPairedConfirmId(qrPayload.device_id);
    } catch {
      toast.error("Network error.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendHeartbeat(id: string) {
    setBusyId(id);
    try {
      const res = await fetch("/api/simulate/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Heartbeat failed.");
        return;
      }
      toast.success("Heartbeat sent.");
      upsertDevice(json.device);
    } catch {
      toast.error("Network error.");
    } finally {
      setBusyId(null);
    }
  }

  async function revokeDevice(id: string) {
    setBusyId(id);
    setRevokeId(null);
    try {
      const res = await fetch(`/api/devices/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Revoke failed.");
        return;
      }
      toast.success("Device revoked.");
      removeDevice(id);
    } catch {
      toast.error("Network error.");
    } finally {
      setBusyId(null);
    }
  }

  function closeAddDialog() {
    setAddOpen(false);
    setNewName("");
    setNewModel("");
    setQrDataUrl(null);
    setQrPayload(null);
    setQrExpiresIn(0);
    setPairedConfirmId(null);
    setShowJson(false);
  }

  void now; // for re-render on clock tick (cards recompute timeAgo)

  // Device health counts
  const activeCount = devices.filter((d) => computeDeviceStatus(d) === "ACTIVE").length;
  const degradedCount = devices.filter((d) => computeDeviceStatus(d) === "DEGRADED").length;
  const inactiveCount = devices.filter((d) => computeDeviceStatus(d) === "INACTIVE" || computeDeviceStatus(d) === "COMPROMISED").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground section-heading-accent">Devices</h2>
          <p className="text-sm text-muted-foreground">
            {devices.length} registered ·{" "}
            {devices.filter((d) => d.isPaired).length} paired
          </p>
        </div>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="size-3.5" />
          Add New Device
        </Button>
      </div>

      {/* Device health summary strip */}
      {devices.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <div
            className="gradient-top-border rounded-lg border border-border bg-card p-3 shadow-inner-glow"
            style={{ "--gradient-color": "var(--success)" } as React.CSSProperties}
          >
            <div className="flex items-center gap-2">
              <div
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: "color-mix(in srgb, var(--success) 10%, transparent)" }}
              >
                <CheckCircle2 className="size-3.5 text-success" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-success">Active</span>
            </div>
            <div className="mt-1 text-xl font-semibold text-mono text-foreground">{formatNumber(activeCount)}</div>
          </div>
          <div
            className="gradient-top-border rounded-lg border border-border bg-card p-3 shadow-inner-glow"
            style={{ "--gradient-color": "var(--warning)" } as React.CSSProperties}
          >
            <div className="flex items-center gap-2">
              <div
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: "color-mix(in srgb, var(--warning) 10%, transparent)" }}
              >
                <AlertTriangle className="size-3.5 text-warning" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-warning">Degraded</span>
            </div>
            <div className="mt-1 text-xl font-semibold text-mono text-foreground">{formatNumber(degradedCount)}</div>
          </div>
          <div
            className="gradient-top-border rounded-lg border border-border bg-card p-3 shadow-inner-glow"
            style={{ "--gradient-color": "var(--error)" } as React.CSSProperties}
          >
            <div className="flex items-center gap-2">
              <div
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: "color-mix(in srgb, var(--error) 10%, transparent)" }}
              >
                <Wifi className="size-3.5 text-error" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-error">Inactive</span>
            </div>
            <div className="mt-1 text-xl font-semibold text-mono text-foreground">{formatNumber(inactiveCount)}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border border-border bg-card p-6 shadow-inner-glow"
            >
              <div className="animate-shimmer h-4 w-24 rounded" />
              <div className="animate-shimmer mt-4 h-8 w-36 rounded" />
              <div className="animate-shimmer mt-2 h-3 w-28 rounded" />
            </div>
          ))}
        </div>
      ) : devices.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title="No devices registered"
          description="Pair an Android device to receive heartbeats and captured SMS notifications. Each device scans a one-time QR code to enrol."
          tone="info"
          action={
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-3.5" />
              Pair a device
            </Button>
          }
        />
      ) : (
        <motion.div
          layout
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          <AnimatePresence>
            {devices.map((d) => (
              <DeviceCard
                key={d.id}
                device={d}
                onRevoke={(id) => setRevokeId(id)}
                onHeartbeat={sendHeartbeat}
                onDetail={(id) => {
                  setDetailDeviceId(id);
                  setDetailOpen(true);
                }}
                busyId={busyId}
              />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Add device dialog */}
      <Dialog open={addOpen} onOpenChange={(o) => (o ? setAddOpen(true) : closeAddDialog())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="size-4" />
              Register a new device
            </DialogTitle>
            <DialogDescription>
              {!qrDataUrl
                ? "Give the device a friendly name. A QR code will be generated for pairing."
                : "Scan this QR with the Android client to pair. Pairing updates this dialog in realtime."}
            </DialogDescription>
          </DialogHeader>

          {!qrDataUrl ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="devName">Device name</Label>
                <Input
                  id="devName"
                  placeholder="e.g. Shop Counter — Phone 1"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="devModel">Model (optional)</Label>
                <Input
                  id="devModel"
                  placeholder="e.g. Samsung Galaxy A35"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                />
              </div>
            </div>
          ) : pairedConfirmId ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-3 py-6"
            >
              <div className="flex size-16 items-center justify-center rounded-full border border-success/40 bg-success/10">
                <CheckCircle2 className="size-8 text-success" />
              </div>
              <p className="text-center text-sm font-medium text-foreground">
                Device paired successfully
              </p>
              <p className="text-center text-xs text-muted-foreground">
                Heartbeat is now live. The device will appear in the list above.
              </p>
            </motion.div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-md border border-border bg-white p-3">
                <img
                  src={qrDataUrl || ""}
                  alt="Pairing QR code"
                  className="size-56"
                />
              </div>
              <div className="flex w-full items-center justify-between text-xs">
                <span className="text-muted-foreground">Expires in</span>
                <span
                  className={`text-mono ${qrExpiresIn < 60 ? "text-error" : "text-foreground"}`}
                >
                  {formatCountdown(qrExpiresIn)}
                </span>
              </div>

              <Collapsible open={showJson} onOpenChange={setShowJson} className="w-full">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <span>View QR payload JSON</span>
                    <ChevronDown
                      className={`size-3.5 transition-transform ${showJson ? "rotate-180" : ""}`}
                    />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-2">
                  <pre className="max-h-40 overflow-auto rounded-md border border-border bg-secondary/30 p-3 text-mono text-[10px] leading-relaxed text-foreground scrollbar-thin">
                    {JSON.stringify(qrPayload, null, 2)}
                  </pre>
                </CollapsibleContent>
              </Collapsible>

              <Button
                variant="outline"
                size="sm"
                className="w-full text-info"
                onClick={simulatePairing}
                disabled={busyId === qrPayload.device_id}
              >
                {busyId === qrPayload.device_id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Radio className="size-3.5" />
                )}
                Simulate Pairing
              </Button>
            </div>
          )}

          <DialogFooter>
            {!qrDataUrl ? (
              <>
                <Button variant="outline" onClick={closeAddDialog}>
                  Cancel
                </Button>
                <Button onClick={createDevice} disabled={creating || !newName.trim()}>
                  {creating ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  Register device
                </Button>
              </>
            ) : (
              <Button onClick={closeAddDialog}>Done</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device detail sheet */}
      <DeviceDetailSheet
        deviceId={detailDeviceId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onRevoke={(id) => setRevokeId(id)}
      />

      {/* Revoke confirmation */}
      <AlertDialog
        open={!!revokeId}
        onOpenChange={(o) => !o && setRevokeId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this device?</AlertDialogTitle>
            <AlertDialogDescription>
              The device will be unpaired immediately and lose access to the
              gateway. Any in-flight heartbeats will be rejected. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => revokeId && revokeDevice(revokeId)}
            >
              Revoke access
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
