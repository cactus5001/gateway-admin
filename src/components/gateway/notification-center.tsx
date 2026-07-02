"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  History,
  X,
  Check,
  CheckCheck,
  Shield,
  CreditCard,
  Smartphone,
  Cpu,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useAppStore, type AppView } from "@/lib/stores/app-store";
import {
  useNotificationStore,
  isSecurityEvent,
  resolveFilterCategory,
  type FilterTab,
  type NotificationItem,
} from "@/lib/stores/notification-store";
import { timeAgo, formatDateTime } from "@/lib/format";

/* ──────────── Constants ──────────── */

const SEVERITY_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

const SEVERITY_COLOR: Record<string, string> = {
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

const CATEGORY_BADGE: Record<string, { label: string; color: string }> = {
  auth: { label: "Security", color: "bg-rose-500/15 text-rose-400 border-rose-500/20" },
  admin: { label: "Security", color: "bg-rose-500/15 text-rose-400 border-rose-500/20" },
  transaction: { label: "Transaction", color: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20" },
  device: { label: "Device", color: "bg-amber-500/15 text-amber-400 border-amber-500/20" },
  webhook: { label: "Webhook", color: "bg-cyan-500/15 text-cyan-400 border-cyan-500/20" },
  api_key: { label: "API Key", color: "bg-violet-500/15 text-violet-400 border-violet-500/20" },
};

const FILTER_TABS: { key: FilterTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "all", label: "All", icon: Bell },
  { key: "security", label: "Security", icon: Shield },
  { key: "transactions", label: "Transactions", icon: CreditCard },
  { key: "devices", label: "Devices", icon: Smartphone },
  { key: "system", label: "System", icon: Cpu },
];

const EMPTY_STATES: Record<FilterTab, { message: string }> = {
  all: { message: "No notifications yet — you're all caught up" },
  security: { message: "No security events to review" },
  transactions: { message: "No transaction notifications" },
  devices: { message: "No device notifications" },
  system: { message: "No system notifications" },
};

const SOUND_KEY = "gw-notif-sound";

/* ──────────── Navigation mapping ──────────── */

function categoryToView(item: NotificationItem): AppView {
  if (isSecurityEvent(item)) return "settings";
  switch (item.category) {
    case "transaction":
      return "transactions";
    case "device":
      return "devices";
    case "api_key":
      return "api-keys";
    case "webhook":
      return "webhooks";
    default:
      return "audit-log";
  }
}

/* ──────────── Sound ──────────── */

function playNotifSound() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.2);
    // Cleanup
    setTimeout(() => ctx.close(), 300);
  } catch {
    /* Web Audio not available — silently ignore */
  }
}

/* ──────────── Component ──────────── */

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const setView = useAppStore((s) => s.setView);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const items = useNotificationStore((s) => s.items);
  const lastSeenAt = useNotificationStore((s) => s.lastSeenAt);
  const hydrated = useNotificationStore((s) => s.hydrated);
  const readIds = useNotificationStore((s) => s.readIds);
  const setItems = useNotificationStore((s) => s.setItems);
  const markAllSeen = useNotificationStore((s) => s.markAllSeen);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const hydrate = useNotificationStore((s) => s.hydrate);
  const prependItem = useNotificationStore((s) => s.prependItem);

  // Track previous item count for sound trigger
  const prevCountRef = useRef(0);

  // Unread count = items not in readIds
  const unreadCount = items.filter((i) => !readIds.has(i.id)).length;

  // Filtered items by active tab
  const filteredItems =
    activeTab === "all"
      ? items
      : items.filter((i) => resolveFilterCategory(i) === activeTab);

  // Category-wise unread counts for badges
  const categoryUnread: Record<FilterTab, number> = {
    all: unreadCount,
    security: items.filter((i) => !readIds.has(i.id) && isSecurityEvent(i)).length,
    transactions: items.filter((i) => !readIds.has(i.id) && i.category === "transaction").length,
    devices: items.filter((i) => !readIds.has(i.id) && i.category === "device").length,
    system: items.filter(
      (i) =>
        !readIds.has(i.id) &&
        !isSecurityEvent(i) &&
        i.category !== "transaction" &&
        i.category !== "device",
    ).length,
  };

  // Load sound preference
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SOUND_KEY);
      if (raw === "true") setSoundEnabled(true);
    } catch {
      /* ignore */
    }
  }, []);

  // Toggle sound
  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // Play sound when new items arrive
  useEffect(() => {
    if (soundEnabled && items.length > prevCountRef.current && prevCountRef.current > 0) {
      playNotifSound();
    }
    prevCountRef.current = items.length;
  }, [items.length, soundEnabled]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/audit-events?limit=20", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.rows || []);
    } catch {
      /* swallow */
    } finally {
      setLoading(false);
    }
  }, [setItems]);

  // Hydrate lastSeenAt from localStorage on mount, then initial load + poll
  useEffect(() => {
    hydrate();
    load();
    pollRef.current = setInterval(load, 30_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [load, hydrate]);

  // Mark as read when opened
  useEffect(() => {
    if (open && items.length > 0) {
      markAllSeen();
    }
  }, [open, items.length, markAllSeen]);

  // Use hydrated to avoid SSR mismatch on the badge
  void hydrated;

  function handleViewAll() {
    setOpen(false);
    setView("audit-log");
  }

  function handleItemClick(item: NotificationItem) {
    markRead(item.id);
    setOpen(false);
    setView(categoryToView(item));
  }

  function handleMarkRead(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    markRead(id);
  }

  function handleMarkAllRead() {
    markAllRead();
  }

  function severityIcon(sev: string) {
    const Icon = SEVERITY_ICON[sev] || Info;
    return <Icon className={`size-3.5 ${SEVERITY_COLOR[sev] || "text-info"}`} />;
  }

  function categoryBadge(cat: string) {
    const badge = CATEGORY_BADGE[cat];
    if (!badge) return null;
    return (
      <span
        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-medium leading-none ${badge.color}`}
      >
        {badge.label}
      </span>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label="Notifications"
          className="relative flex size-8 items-center justify-center rounded-md border border-border bg-secondary/40 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bell className="size-3.5" />
          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="absolute -right-1 -top-1 flex size-4 items-center justify-center"
            >
              <span className="absolute size-full rounded-full bg-error animate-ping-soft" />
              <span className="relative flex size-4 items-center justify-center rounded-full bg-error text-[9px] font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            </motion.span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[400px] gap-0 border-border bg-card p-0 overflow-hidden"
      >
        {/* Gradient border top */}
        <div className="h-[2px] w-full bg-gradient-to-r from-[#E2136E] via-[#F37021] to-info" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-muted-foreground" />
            <span className="text-sm font-semibold text-foreground">
              Notifications
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-error/15 px-2 py-0.5 text-[10px] font-medium text-error">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {/* Sound toggle */}
            <button
              onClick={toggleSound}
              className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label={soundEnabled ? "Disable notification sound" : "Enable notification sound"}
              title={soundEnabled ? "Sound on" : "Sound off"}
            >
              {soundEnabled ? (
                <Volume2 className="size-3.5 text-info" />
              ) : (
                <VolumeX className="size-3.5" />
              )}
            </button>
            {/* Mark all as read */}
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label="Mark all as read"
                title="Mark all as read"
              >
                <CheckCheck className="size-3.5" />
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              className="rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Close notifications"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Category filter tabs */}
        <div className="flex items-center gap-0.5 border-b border-border px-2 py-1.5">
          {FILTER_TABS.map((tab) => {
            const count = categoryUnread[tab.key];
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`relative flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                  isActive
                    ? "bg-secondary/60 text-foreground"
                    : "text-muted-foreground hover:bg-secondary/30 hover:text-foreground"
                }`}
              >
                <tab.icon className="size-3" />
                <span>{tab.label}</span>
                {count > 0 && (
                  <span className="ml-0.5 flex size-4 items-center justify-center rounded-full bg-error/20 text-[9px] font-bold text-error">
                    {count > 9 ? "9+" : count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* List */}
        <div className="max-h-[400px] overflow-y-auto scrollbar-thin">
          {loading && items.length === 0 ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-2.5 px-1">
                  <div className="size-7 shrink-0 animate-shimmer rounded-md" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-3/4 animate-shimmer rounded" />
                    <div className="h-2 w-1/3 animate-shimmer rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <Bell className="size-4" />
              </div>
              <p className="text-xs text-muted-foreground">
                {EMPTY_STATES[activeTab].message}
              </p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {filteredItems.map((item, i) => {
                const isRead = readIds.has(item.id);
                const isNew =
                  item.isNew ||
                  !lastSeenAt ||
                  new Date(item.createdAt) > new Date(lastSeenAt);
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={
                      item.isNew
                        ? { opacity: 0, y: -12, backgroundColor: "rgba(34,197,94,0.15)" }
                        : { opacity: 0, y: -4 }
                    }
                    animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.25) }}
                    onClick={() => handleItemClick(item)}
                    className={`group relative flex cursor-pointer gap-2.5 px-4 py-2.5 transition-colors hover:bg-secondary/40 ${
                      !isRead
                        ? "border-l-2 border-l-[#E2136E] bg-secondary/20"
                        : ""
                    } ${isNew && !isRead ? "bg-secondary/30" : ""}`}
                  >
                    {/* Unread dot */}
                    {!isRead && (
                      <span className="absolute left-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-[#E2136E] animate-pulse-ring" />
                    )}

                    <div className="ml-2 shrink-0 pt-0.5">
                      {severityIcon(item.severity)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs leading-snug text-foreground">
                          {item.message}
                        </p>
                        {/* Mark read button */}
                        {!isRead && (
                          <button
                            onClick={(e) => handleMarkRead(e, item.id)}
                            className="shrink-0 rounded p-0.5 text-muted-foreground opacity-0 transition-all hover:bg-secondary hover:text-foreground group-hover:opacity-100"
                            aria-label="Mark as read"
                          >
                            <Check className="size-3" />
                          </button>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {categoryBadge(item.category)}
                        <span className="text-mono text-[10px] uppercase tracking-wider text-muted-foreground/70">
                          {item.action}
                        </span>
                        <span className="text-muted-foreground/40">·</span>
                        <span
                          className="text-mono text-[10px] text-muted-foreground"
                          title={formatDateTime(item.createdAt)}
                        >
                          {timeAgo(item.createdAt)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-border px-4 py-2.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center text-xs text-muted-foreground hover:text-foreground"
            onClick={handleViewAll}
          >
            <History className="size-3.5" />
            View all in Activity Log
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
