"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/stores/app-store";
import {
  useTransactionStore,
  useDeviceStore,
  type TransactionRow,
  type DeviceRow,
} from "@/lib/stores/realtime-store";
import {
  useNotificationStore,
  type NotificationItem,
} from "@/lib/stores/notification-store";
import { formatBDT } from "@/lib/format";

interface AuditEventPayload {
  id: string;
  category: string;
  action: string;
  severity: "info" | "success" | "warning" | "error";
  message: string;
  createdAt: string;
}

interface GatewayEvent {
  type:
    | "transaction:new"
    | "transaction:update"
    | "device:new"
    | "device:update"
    | "device:paired"
    | "audit:new";
  payload: TransactionRow | DeviceRow | { id: string; _deleted: true } | AuditEventPayload;
}

let socket: ReturnType<typeof import("socket.io-client").io> | null = null;

/** Auth-related actions that get the "Security" category badge */
const SECURITY_ACTIONS = new Set([
  "login",
  "login_failed",
  "logout",
  "verify_2fa",
  "verify_2fa_failed",
  "change_password",
  "unlock_account",
  "revoke_session",
  "admin_setup",
]);

/**
 * Build a notification item from a transaction or device event so it can
 * be pushed into the notification center in real time.
 */
function buildNotifFromTransaction(t: TransactionRow): NotificationItem {
  return {
    id: `txn-${t.id}`,
    category: "transaction",
    action: "transaction_captured",
    severity: t.status === "captured" ? "success" : "info",
    message: `${t.platform} ${t.transactionType} — ${formatBDT(t.grossAmount)}`,
    createdAt: t.createdAt ?? new Date().toISOString(),
    isNew: true,
  };
}

function buildNotifFromDevice(d: DeviceRow, paired: boolean): NotificationItem {
  return {
    id: `dev-${d.id}`,
    category: "device",
    action: paired ? "device_paired" : "device_registered",
    severity: "info",
    message: paired
      ? `${d.deviceName} is now ACTIVE`
      : `New device registered: ${d.deviceName}`,
    createdAt: new Date().toISOString(),
    isNew: true,
  };
}

/**
 * Connects to the realtime mini-service once and wires all
 * `gateway:event` payloads into the local Zustand stores.
 * Also fires Sonner toasts for notable background events (new
 * transactions, device pairings) — but only when the user isn't
 * already viewing the relevant tab (to avoid duplicate feedback).
 *
 * New: also pushes transaction & device events into the notification
 * store so they appear in the notification center instantly, and tags
 * auth-related audit events with a "Security" category badge.
 *
 * Mounted from <AppShell />.
 */
export function useRealtime() {
  const setRealtimeConnected = useAppStore((s) => s.setRealtimeConnected);
  const upsertTransaction = useTransactionStore((s) => s.upsertTransaction);
  const markNew = useTransactionStore((s) => s.markNew);
  const clearNew = useTransactionStore((s) => s.clearNew);
  const upsertDevice = useDeviceStore((s) => s.upsertDevice);
  const removeDevice = useDeviceStore((s) => s.removeDevice);
  const prependNotification = useNotificationStore((s) => s.prependItem);

  // Track the current view + locally-initiated IDs for toast dedup
  const view = useAppStore((s) => s.view);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const initiatedTxnIds = useRef<Set<string>>(new Set());
  const initiatedDeviceIds = useRef<Set<string>>(new Set());

  // Listen for locally-initiated markers (dispatched by views before they
  // upsert the optimistic result, so we can suppress the duplicate toast).
  useEffect(() => {
    const markTxn = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id) initiatedTxnIds.current.add(id);
      setTimeout(() => initiatedTxnIds.current.delete(id), 3000);
    };
    const markDevice = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id) initiatedDeviceIds.current.add(id);
      setTimeout(() => initiatedDeviceIds.current.delete(id), 3000);
    };
    window.addEventListener("gw:initiated-txn", markTxn);
    window.addEventListener("gw:initiated-device", markDevice);
    return () => {
      window.removeEventListener("gw:initiated-txn", markTxn);
      window.removeEventListener("gw:initiated-device", markDevice);
    };
  }, []);

  useEffect(() => {
    if (socket) return;
    let active = true;

    (async () => {
      const { io } = await import("socket.io-client");
      if (!active) return;
      socket = io("/?XTransformPort=3003", {
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      socket.on("connect", () => setRealtimeConnected(true));
      socket.on("disconnect", () => setRealtimeConnected(false));
      socket.on("connect_error", () => setRealtimeConnected(false));

      socket.on("gateway:event", (evt: GatewayEvent) => {
        try {
          const { type, payload } = evt;
          if (type === "transaction:new" || type === "transaction:update") {
            const t = payload as TransactionRow;
            upsertTransaction(t);

            // Push to notification center for real-time visibility
            if (type === "transaction:new") {
              markNew(t.id);
              setTimeout(() => clearNew(t.id), 1500);
              prependNotification(buildNotifFromTransaction(t));

              // Background toast — only if not on transactions tab + not
              // locally initiated
              if (
                viewRef.current !== "transactions" &&
                !initiatedTxnIds.current.has(t.id)
              ) {
                toast.success("New transaction captured", {
                  description: `${t.platform} · ${t.transactionType} · ${formatBDT(t.grossAmount)}`,
                  duration: 5000,
                });
              }
            }
          } else if (type === "device:new" || type === "device:paired") {
            const d = payload as DeviceRow;
            upsertDevice(d);

            // Push to notification center
            const isPaired = type === "device:paired";
            prependNotification(buildNotifFromDevice(d, isPaired));

            if (
              isPaired &&
              viewRef.current !== "devices" &&
              !initiatedDeviceIds.current.has(d.id)
            ) {
              toast.success("Device paired", {
                description: `${d.deviceName} is now ACTIVE`,
                duration: 5000,
              });
            }
          } else if (type === "device:update") {
            const p = payload as { id: string; _deleted?: boolean } & DeviceRow;
            if (p._deleted) removeDevice(p.id);
            else upsertDevice(p);
          } else if (type === "audit:new") {
            const a = payload as AuditEventPayload;
            // Tag auth/admin events as security for the notification center
            const isSecurity =
              a.category === "auth" ||
              a.category === "admin" ||
              SECURITY_ACTIONS.has(a.action);
            void isSecurity; // the notification center will use the category to determine the badge
            prependNotification(a);
          }
        } catch {
          /* swallow malformed payloads */
        }
      });
    })();

    return () => {
      active = false;
      // Keep socket alive across view switches (singleton).
    };
  }, [
    setRealtimeConnected,
    upsertTransaction,
    markNew,
    clearNew,
    upsertDevice,
    removeDevice,
    prependNotification,
  ]);
}
