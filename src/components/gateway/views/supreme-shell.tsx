"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Building2,
  ChevronLeft,
  Hammer,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { LogicPayWordmark } from "../logo";
import { useAppStore, type AppView } from "@/lib/stores/app-store";
import { formatClock } from "@/lib/format";

/**
 * SupremeShell — layout chrome for the supreme control panel.
 *
 * Distinct from the tenant AppShell: red accent (#DC2626) on the sidebar
 * active item left border, a small "SUPREME CONTROL" red pill in the
 * sidebar header, and a "SUPREME" red badge in the top bar.
 *
 * Wraps the 4 sub-views (overview / tenants / logs / builds) + a config
 * placeholder. Takes `children` so page.tsx (Task 11) can render the
 * active view inside.
 */

interface NavItem {
  view: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV: NavItem[] = [
  { view: "supreme-overview", label: "Platform Overview", icon: LayoutDashboard },
  { view: "supreme-tenants", label: "Tenant Management", icon: Building2 },
  { view: "supreme-logs", label: "Access Logs", icon: ScrollText },
  { view: "supreme-builds", label: "APK Build Manager", icon: Hammer },
  { view: "supreme-config", label: "System Configuration", icon: Settings },
];

const VIEW_TITLES: Partial<Record<AppView, string>> = {
  "supreme-overview": "Platform Overview",
  "supreme-tenants": "Tenant Management",
  "supreme-logs": "Access Logs",
  "supreme-builds": "APK Build Manager",
  "supreme-config": "System Configuration",
};

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);

  return (
    <nav className="flex-1 space-y-1 px-2" aria-label="Supreme primary">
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
                  className={`group relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-all ${
                    active
                      ? "bg-[#DC2626]/10 text-foreground"
                      : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                  } ${collapsed ? "justify-center" : ""}`}
                >
                  {/* Red left border on active item */}
                  {active && (
                    <motion.span
                      layoutId="supreme-sidebar-active"
                      className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full"
                      style={{
                        background: "linear-gradient(to bottom, #DC2626, #7F1D1D)",
                      }}
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  {active && (
                    <span
                      className="pointer-events-none absolute inset-0 rounded-md opacity-60"
                      style={{
                        background:
                          "linear-gradient(90deg, rgba(220,38,38,0.10) 0%, transparent 60%)",
                      }}
                    />
                  )}
                  <Icon
                    className={`relative size-4 shrink-0 transition-colors ${
                      active
                        ? "text-[#DC2626]"
                        : "text-muted-foreground group-hover:text-foreground"
                    }`}
                  />
                  {!collapsed && (
                    <span className="relative flex-1 truncate text-left">
                      {item.label}
                    </span>
                  )}
                </button>
              </TooltipTrigger>
              {collapsed && (
                <TooltipContent side="right" className="text-xs">
                  {item.label}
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
  const supremeAdmin = useAppStore((s) => s.supremeAdmin);
  const setSupremeAdmin = useAppStore((s) => s.setSupremeAdmin);
  const setAuthMode = useAppStore((s) => s.setAuthMode);
  const setView = useAppStore((s) => s.setView);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/supreme/logout", { method: "POST" });
      toast.success("Supreme session ended.");
    } catch {
      /* still clear locally */
    } finally {
      setSupremeAdmin(null);
      setAuthMode(null);
      setView("landing");
      setLoggingOut(false);
    }
  }

  if (collapsed) {
    return (
      <div className="border-t border-border p-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={logout}
          disabled={loggingOut}
          aria-label="Logout"
          className="w-full text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
        >
          <LogOut className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="border-t border-border p-3">
      <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
        <div
          className="flex size-8 items-center justify-center rounded-md text-xs font-semibold text-white"
          style={{ background: "linear-gradient(135deg, #DC2626, #7F1D1D)" }}
        >
          {supremeAdmin?.fullName?.[0]?.toUpperCase() || "S"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-foreground">
            {supremeAdmin?.fullName || "Supreme Admin"}
          </p>
          <p className="truncate text-[10px] text-muted-foreground text-mono">
            {supremeAdmin?.username}
          </p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={logout}
        disabled={loggingOut}
        className="mt-1 w-full justify-start text-[#DC2626] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
      >
        <LogOut className="size-3.5" />
        {loggingOut ? "Logging out…" : "Logout"}
      </Button>
    </div>
  );
}

export function SupremeShell({ children }: { children: React.ReactNode }) {
  const view = useAppStore((s) => s.view);
  const now = useAppStore((s) => s.now);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);

  const [mobileOpen, setMobileOpen] = useState(false);

  // Top progress bar on view change
  const [progressing, setProgressing] = useState(false);
  const prevViewRef = useRef<AppView>(view);
  useEffect(() => {
    if (prevViewRef.current !== view) {
      prevViewRef.current = view;
      const raf = requestAnimationFrame(() => setProgressing(true));
      const t = setTimeout(() => setProgressing(false), 600);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(t);
      };
    }
  }, [view]);

  const clock = formatClock(new Date(now));
  const title = VIEW_TITLES[view] || "Supreme Control";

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
          <div className="flex items-center gap-2">
            <LogicPayWordmark collapsed={sidebarCollapsed} size={28} />
          </div>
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
        {!sidebarCollapsed && (
          <div className="px-3 pt-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-white"
              style={{ background: "linear-gradient(135deg, #DC2626, #7F1D1D)" }}
            >
              ⚡ Supreme Control
            </span>
          </div>
        )}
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
          <SheetTitle className="sr-only">Supreme navigation</SheetTitle>
          <div className="flex h-14 items-center border-b border-border px-4">
            <LogicPayWordmark />
          </div>
          <div className="px-3 pt-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-white"
              style={{ background: "linear-gradient(135deg, #DC2626, #7F1D1D)" }}
            >
              ⚡ Supreme Control
            </span>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin py-4">
            <SidebarNav
              collapsed={false}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
          <SidebarFooter collapsed={false} />
        </SheetContent>
      </Sheet>

      {/* Main content */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top progress bar */}
        <AnimatePresence>
          {progressing && (
            <motion.div
              key="supreme-top-progress"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="pointer-events-none absolute left-0 right-0 top-0 z-50 h-0.5 origin-left"
              style={{
                background:
                  "linear-gradient(90deg, #DC2626, #7F1D1D, transparent)",
                willChange: "transform",
              }}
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
              {title}
            </h1>
            <span
              className="hidden shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-white sm:inline-flex"
              style={{ background: "linear-gradient(135deg, #DC2626, #7F1D1D)" }}
            >
              Supreme
            </span>
          </div>
          <div className="relative flex items-center gap-2 md:gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-xs font-medium text-mono text-foreground">
                {clock.time}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {clock.date}
              </div>
            </div>
            <div className="text-xs font-medium text-mono text-foreground sm:hidden">
              {clock.time}
            </div>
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
    </div>
  );
}
