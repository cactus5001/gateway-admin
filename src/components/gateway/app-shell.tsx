"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  BookOpen,
  ChevronLeft,
  CreditCard,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Smartphone,
  Settings,
  Command,
  Sun,
  TrendingUp,
  Webhook,
  History,
  Activity,
  DollarSign,
  Cpu,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { LogicPayWordmark } from "./logo";
import { LivePill } from "./primitives";
import { useAppStore, type AppView } from "@/lib/stores/app-store";
import { useTransactionStore } from "@/lib/stores/realtime-store";
import { useRealtime } from "./use-realtime";
import { CommandPalette } from "./command-palette";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { NotificationCenter } from "./notification-center";
import { formatBDT, formatClock, formatNumber } from "@/lib/format";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface NavItem {
  view: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  key?: number; // optional keyboard shortcut number (1-9)
}

const NAV: NavItem[] = [
  { view: "overview", label: "Overview", icon: LayoutDashboard, key: 1 },
  { view: "insights", label: "Insights", icon: TrendingUp },
  { view: "transactions", label: "Transactions", icon: Receipt, key: 2 },
  { view: "devices", label: "Devices", icon: Smartphone, key: 3 },
  { view: "payment-intents", label: "Payment Intents", icon: CreditCard, key: 4 },
  { view: "api-keys", label: "API Keys", icon: KeyRound, key: 5 },
  { view: "webhooks", label: "Webhooks", icon: Webhook, key: 6 },
  { view: "audit-log", label: "Activity Log", icon: History, key: 7 },
  { view: "reports", label: "Reports & Exports", icon: FileText },
  { view: "documentation", label: "Documentation", icon: BookOpen, key: 8 },
  { view: "download", label: "Download APK", icon: Download },
  { view: "settings", label: "Settings", icon: Settings, key: 9 },
];

const VIEW_TITLES: Record<AppView, string> = {
  setup: "Setup",
  login: "Login",
  "verify-2fa": "Verify",
  overview: "Overview",
  insights: "Insights & Analytics",
  transactions: "Transactions",
  devices: "Devices",
  "payment-intents": "Payment Intents",
  "api-keys": "API Keys",
  webhooks: "Webhooks",
  "audit-log": "Activity Log",
  reports: "Reports & Exports",
  documentation: "Documentation",
  download: "Download APK",
  settings: "Settings",
};

/** Quick stats mini-popover content — shows today's volume, txn count, active devices. */
function QuickStatsContent() {
  const transactions = useTransactionStore((s) => s.transactions);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const todays = transactions.filter(
    (t) => new Date(t.createdAt).getTime() >= startOfToday,
  );
  const volume = todays.reduce((s, t) => s + (t.netAmount || 0), 0);
  // crude device count from txn store
  const deviceSet = new Set(transactions.map((t) => t.deviceId).filter(Boolean));

  return (
    <div className="w-64 space-y-2 p-1">
      <div className="flex items-center justify-between px-1 pb-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Today
        </p>
        <span className="text-[9px] text-muted-foreground text-mono">
          {now.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-1">
        <div className="flex items-center gap-2.5 rounded-md border border-border bg-card/60 px-2.5 py-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-success/10 text-success">
            <DollarSign className="size-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Net volume
            </p>
            <p className="truncate text-sm font-semibold text-mono text-foreground">
              {formatBDT(volume)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-md border border-border bg-card/60 px-2.5 py-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-info/10 text-info">
            <Activity className="size-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Transactions
            </p>
            <p className="truncate text-sm font-semibold text-mono text-foreground">
              {formatNumber(todays.length)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-md border border-border bg-card/60 px-2.5 py-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-warning/10 text-warning">
            <Cpu className="size-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Active devices
            </p>
            <p className="truncate text-sm font-semibold text-mono text-foreground">
              {formatNumber(deviceSet.size)}
            </p>
          </div>
        </div>
      </div>
      <p className="px-1 pt-1 text-[9px] text-muted-foreground">
        Snapshot from realtime store · refreshed every event
      </p>
    </div>
  );
}

function SidebarNav({
  onNavigate,
  collapsed,
}: {
  onNavigate?: () => void;
  collapsed: boolean;
}) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);

  return (
    <nav className="flex-1 space-y-1 px-2" aria-label="Primary">
      <TooltipProvider delayDuration={400}>
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = view === item.view;
          return (
            <Tooltip key={item.view}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => {
                    setView(item.view);
                    onNavigate?.();
                  }}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.label}
                  className={`nav-item-hover group relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-all ${
                    active
                      ? "bg-secondary text-foreground shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  } ${collapsed ? "justify-center" : ""}`}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-transparent via-info to-transparent"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  {active && (
                    <span
                      className="pointer-events-none absolute inset-0 rounded-md opacity-50"
                      style={{
                        background:
                          "linear-gradient(90deg, rgba(64,160,220,0.10) 0%, transparent 60%)",
                      }}
                    />
                  )}
                  {/* Gradient underline on active item */}
                  {active && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-2 bottom-0 h-px bg-gradient-to-r from-transparent via-info/60 to-transparent"
                    />
                  )}
                  <Icon
                    className={`relative size-4 shrink-0 transition-colors ${
                      active
                        ? "text-info"
                        : "text-muted-foreground group-hover:text-foreground"
                    }`}
                  />
                  {!collapsed && (
                    <span className="relative flex-1 truncate text-left">
                      {item.label}
                    </span>
                  )}
                  {!collapsed && item.key && (
                    <kbd
                      className={`relative shrink-0 rounded border px-1 py-0.5 text-[9px] font-medium text-mono transition-opacity ${
                        active
                          ? "border-info/30 bg-info/10 text-info opacity-100"
                          : "border-border bg-secondary/40 text-muted-foreground opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      {item.key}
                    </kbd>
                  )}
                </button>
              </TooltipTrigger>
              {collapsed && (
                <TooltipContent
                  side="right"
                  className="flex items-center gap-2 text-xs"
                >
                  {item.label}
                  {item.key && (
                    <kbd className="rounded border border-border bg-secondary px-1 text-[9px] text-mono">
                      {item.key}
                    </kbd>
                  )}
                </TooltipContent>
              )}
            </Tooltip>
          );
        })}
      </TooltipProvider>
    </nav>
  );
}

function SidebarFooter({ collapsed }: { collapsed: boolean }) {
  const admin = useAppStore((s) => s.admin);
  const setView = useAppStore((s) => s.setView);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out.");
      setView("landing");
      // Trigger re-bootstrap from parent
      window.dispatchEvent(new CustomEvent("gw:rebootstrap"));
    } catch {
      toast.error("Logout failed.");
    }
  }

  if (collapsed) {
    return (
      <div className="border-t border-border p-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={logout}
          aria-label="Logout"
          className="w-full"
        >
          <LogOut className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="border-t border-border p-3">
      <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
        <div className="flex size-8 items-center justify-center rounded-md bg-secondary text-xs font-semibold text-foreground">
          {admin?.name?.[0]?.toUpperCase() || "A"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">
            {admin?.name || "Admin"}
          </p>
          <p className="truncate text-[10px] text-muted-foreground text-mono">
            {admin?.email}
          </p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={logout}
        className="mt-1 w-full justify-start text-muted-foreground hover:text-foreground"
      >
        <LogOut className="size-3.5" />
        Logout
      </Button>
    </div>
  );
}

/** First-visit command-palette hint tooltip — dismissible, persisted to localStorage. */
function CommandPaletteHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      const seen = localStorage.getItem("gw-cmdk-hint-seen");
      if (!seen) {
        const t = setTimeout(() => setShow(true), 1500);
        return () => clearTimeout(t);
      }
    } catch {
      /* ignore */
    }
  }, []);

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem("gw-cmdk-hint-seen", "1");
    } catch {
      /* ignore */
    }
  }

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="absolute right-4 top-16 z-40 w-64 rounded-lg border border-info/30 bg-popover p-3 shadow-elevated"
        >
          <div className="flex items-start gap-2.5">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-info/10 text-info">
              <Command className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Quick switch anything
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Press{" "}
                <kbd className="rounded border border-border bg-secondary px-1 py-0.5 text-[9px] text-mono">
                  ⌘K
                </kbd>{" "}
                to open the command palette and jump to any view, transaction, or
                device.
              </p>
            </div>
            <button
              onClick={dismiss}
              aria-label="Dismiss hint"
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const now = useAppStore((s) => s.now);
  const realtimeConnected = useAppStore((s) => s.realtimeConnected);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return (localStorage.getItem("gw-theme") as "dark" | "light" | null) ?? "dark";
  });

  // Top progress bar — animates on every view change
  const [progressing, setProgressing] = useState(false);
  const prevViewRef = useRef<AppView>(view);
  useEffect(() => {
    if (prevViewRef.current !== view) {
      prevViewRef.current = view;
      // Defer to next tick to avoid cascading renders
      const raf = requestAnimationFrame(() => setProgressing(true));
      const t = setTimeout(() => setProgressing(false), 600);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(t);
      };
    }
  }, [view]);

  useRealtime();

  // Seed the transaction store on mount so the Overview "Recent activity"
  // panel and Transactions view have data immediately (without waiting for
  // the user to navigate to Transactions). Only seeds when the store is
  // empty to avoid clobbering filters applied by the Transactions view.
  const setTransactions = useTransactionStore((s) => s.setTransactions);
  useEffect(() => {
    if (useTransactionStore.getState().transactions.length === 0) {
      fetch("/api/transactions?limit=50", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.rows?.length) {
            setTransactions(data.rows, data.total);
          }
        })
        .catch(() => {
          /* ignore — view-level fetches will retry */
        });
    }
  }, [setTransactions]);

  // Deep-linking via URL hash: #txn/<id> opens the transaction detail,
  // #device/<id> opens the device detail. Dispatches custom events that
  // the respective views listen for. Also handles initial load hash.
  useEffect(() => {
    function handleHash() {
      const hash = window.location.hash.slice(1);
      const txnMatch = hash.match(/^txn\/(.+)$/);
      const deviceMatch = hash.match(/^device\/(.+)$/);
      const intentMatch = hash.match(/^intent\/(.+)$/);
      const webhookMatch = hash.match(/^webhook\/(.+)$/);
      const auditMatch = hash.match(/^audit\/(.+)$/);
      if (txnMatch) {
        setView("transactions");
        // Small delay to let the view mount
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("gw:open-txn-detail", { detail: txnMatch[1] }),
          );
        }, 300);
        // Clear the hash so the same link can be re-opened later
        history.replaceState(null, "", window.location.pathname);
      } else if (auditMatch) {
        setView("audit-log");
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("gw:open-audit-detail", { detail: auditMatch[1] }),
          );
        }, 300);
        history.replaceState(null, "", window.location.pathname);
      } else if (deviceMatch) {
        setView("devices");
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("gw:open-device-detail", { detail: deviceMatch[1] }),
          );
        }, 300);
        history.replaceState(null, "", window.location.pathname);
      } else if (intentMatch) {
        setView("payment-intents");
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("gw:open-intent-detail", { detail: intentMatch[1] }),
          );
        }, 300);
        history.replaceState(null, "", window.location.pathname);
      } else if (webhookMatch) {
        setView("webhooks");
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("gw:open-webhook-detail", { detail: webhookMatch[1] }),
          );
        }, 300);
        history.replaceState(null, "", window.location.pathname);
      }
    }
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [setView]);

  // Apply the theme class to <html> whenever it changes. The initial state
  // is read from localStorage synchronously above (no effect-induced render).
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("gw-theme", next);
      return next;
    });
  };

  const clock = formatClock(new Date(now));

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-background transition-all duration-200 md:flex ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div
          className={`flex h-14 items-center border-b border-border px-4 ${sidebarCollapsed ? "justify-center" : "justify-between"}`}
        >
          <LogicPayWordmark collapsed={sidebarCollapsed} />
          {!sidebarCollapsed && (
            <button
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}
        </div>
        {sidebarCollapsed && (
          <button
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 rounded p-1 text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="size-4 rotate-180" />
          </button>
        )}
        <div className="flex-1 overflow-y-auto scrollbar-thin py-4">
          <SidebarNav collapsed={sidebarCollapsed} />
        </div>
        <SidebarFooter collapsed={sidebarCollapsed} />
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-14 items-center border-b border-border px-4">
            <LogicPayWordmark />
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin py-4">
            <SidebarNav collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
          <SidebarFooter collapsed={false} />
        </SheetContent>
      </Sheet>

      {/* Main content */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top progress bar — animates on view changes */}
        <AnimatePresence>
          {progressing && (
            <motion.div
              key="top-progress"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="pointer-events-none absolute left-0 right-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-[#E2136E] via-[#F37021] to-info"
              style={{ willChange: "transform" }}
            />
          )}
        </AnimatePresence>

        {/* Top bar */}
        <header className="frosted-panel sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </Button>
            <h1 className="truncate text-sm font-semibold text-foreground">
              {VIEW_TITLES[view]}
            </h1>
          </div>
          <div className="relative flex items-center gap-2 md:gap-3">
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={toggleTheme}
                    aria-label="Toggle theme"
                    className="flex size-8 items-center justify-center rounded-md border border-border bg-secondary/40 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    {theme === "dark" ? (
                      <Sun className="size-3.5" />
                    ) : (
                      <Moon className="size-3.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  {theme === "dark" ? "Switch to light" : "Switch to dark"}
                  <span className="ml-1 text-muted-foreground">(T)</span>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <KeyboardShortcuts />
            <NotificationCenter />
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("gw:open-palette"))}
              className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label="Open command palette"
            >
              <Command className="size-3.5" />
              <span className="hidden sm:inline">Quick switch</span>
              <kbd className="hidden shrink-0 rounded border border-border bg-background px-1 py-0.5 text-[9px] font-medium sm:block">
                ⌘K
              </kbd>
            </button>
            <LivePill connected={realtimeConnected} />
            {/* Quick stats popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  aria-label="Today's quick stats"
                  className="hidden items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:flex"
                >
                  <Activity className="size-3.5 text-info" />
                  <span className="text-mono">Stats</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={6}
                className="border-border bg-popover p-2 shadow-elevated"
              >
                <QuickStatsContent />
              </PopoverContent>
            </Popover>
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-mono text-foreground">
                {clock.time}
              </div>
              <div className="text-[10px] text-muted-foreground">{clock.date}</div>
            </div>
            <div className="text-xs font-medium text-mono text-foreground sm:hidden">
              {clock.time}
            </div>
            <CommandPaletteHint />
          </div>
        </header>

        {/* View content */}
        <main className="flex-1 overflow-y-auto scrollbar-thin bg-grid">
          <div className="mx-auto max-w-[1400px] p-4 md:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
