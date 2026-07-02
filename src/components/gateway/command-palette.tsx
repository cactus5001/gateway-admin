"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Download,
  FileText,
  KeyRound,
  LayoutDashboard,
  Receipt,
  Smartphone,
  CreditCard,
  Settings,
  Search,
  CornerDownLeft,
  Command,
  Webhook,
  History,
  Activity,
  Loader2,
  ExternalLink,
  Hash,
  Zap,
} from "lucide-react";
import { useAppStore, type AppView } from "@/lib/stores/app-store";
import {
  Command as CommandPrimitive,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { formatBDT, formatDateTime, timeAgo } from "@/lib/format";

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
  group: "Navigate" | "Actions";
  keywords?: string;
}

interface SearchTransaction {
  id: string;
  transactionId: string;
  platform: "bKash" | "Nagad";
  transactionType: string;
  senderNumber: string;
  netAmount: number;
  status: string;
  createdAt: string;
  kind: "transaction";
}
interface SearchDevice {
  id: string;
  deviceName: string;
  deviceModel: string | null;
  isPaired: boolean;
  isActive: boolean;
  status: string;
  kind: "device";
}
interface SearchIntent {
  id: string;
  merchantRef: string | null;
  platform: "bKash" | "Nagad";
  netAmount: number;
  status: string;
  createdAt: string;
  expiresAt: string;
  kind: "intent";
}
interface SearchApiKey {
  id: string;
  label: string;
  keyPreview: string;
  isActive: boolean;
  createdAt: string;
  kind: "apiKey";
}
interface SearchAudit {
  id: string;
  category: string;
  action: string;
  severity: string;
  message: string;
  createdAt: string;
  kind: "audit";
}
interface SearchResults {
  transactions: SearchTransaction[];
  devices: SearchDevice[];
  intents: SearchIntent[];
  apiKeys: SearchApiKey[];
  audit: SearchAudit[];
  total: number;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const setView = useAppStore((s) => s.setView);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Global hotkey: Cmd+K / Ctrl+K to toggle, plus custom event from button
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const openHandler = () => setOpen(true);
    window.addEventListener("keydown", handler);
    window.addEventListener("gw:open-palette", openHandler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("gw:open-palette", openHandler);
    };
  }, []);

  // Reset query when closing
  useEffect(() => {
    if (!open) {
      setQuery("");
      setResults(null);
    }
  }, [open]);

  // Debounced search when query >= 2 chars
  const runSearch = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json: SearchResults = await res.json();
        setResults(json);
      }
    } catch {
      /* ignore */
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setResults(null);
      setSearching(false);
      return;
    }
    debounceRef.current = setTimeout(() => runSearch(query), 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, runSearch]);

  const navTo = (v: AppView) => {
    setView(v);
    setOpen(false);
  };

  const openTxn = (id: string) => {
    setView("transactions");
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("gw:open-txn-detail", { detail: id }),
      );
    }, 250);
    setOpen(false);
  };
  const openDevice = (id: string) => {
    setView("devices");
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("gw:open-device-detail", { detail: id }),
      );
    }, 250);
    setOpen(false);
  };
  const openIntent = (id: string) => {
    setView("payment-intents");
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("gw:open-intent-detail", { detail: id }),
      );
    }, 250);
    setOpen(false);
  };
  const openWebhook = (id: string) => {
    setView("webhooks");
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("gw:open-webhook-detail", { detail: id }),
      );
    }, 250);
    setOpen(false);
  };
  const openAudit = () => {
    navTo("audit-log");
  };

  const navItems: PaletteItem[] = [
    { id: "nav-overview", label: "Overview", hint: "Dashboard home", icon: LayoutDashboard, action: () => navTo("overview"), group: "Navigate", keywords: "home dashboard stats" },
    { id: "nav-txns", label: "Transactions", hint: "Realtime ledger", icon: Receipt, action: () => navTo("transactions"), group: "Navigate", keywords: "ledger payments sms" },
    { id: "nav-devices", label: "Devices", hint: "Paired Android clients", icon: Smartphone, action: () => navTo("devices"), group: "Navigate", keywords: "phone qr pair" },
    { id: "nav-keys", label: "API Keys", hint: "Merchant credentials", icon: KeyRound, action: () => navTo("api-keys"), group: "Navigate", keywords: "api token merchant pgw" },
    { id: "nav-intents", label: "Payment Intents", hint: "Merchant payment requests", icon: CreditCard, action: () => navTo("payment-intents"), group: "Navigate", keywords: "intent payment merchant" },
    { id: "nav-webhooks", label: "Webhooks", hint: "Delivery queue + retries", icon: Webhook, action: () => navTo("webhooks"), group: "Navigate", keywords: "webhook delivery retry callback" },
    { id: "nav-audit", label: "Activity Log", hint: "Audit trail timeline", icon: History, action: () => navTo("audit-log"), group: "Navigate", keywords: "audit log activity timeline history events" },
    { id: "nav-reports", label: "Reports & Exports", hint: "Scheduled digests + export center", icon: FileText, action: () => navTo("reports"), group: "Navigate", keywords: "reports exports schedule digest csv json telegram" },
    { id: "nav-docs", label: "Documentation", hint: "API reference + AI prompt", icon: BookOpen, action: () => navTo("documentation"), group: "Navigate", keywords: "docs api reference" },
    { id: "nav-download", label: "Download APK", hint: "Android client build", icon: Download, action: () => navTo("download"), group: "Navigate", keywords: "apk android app" },
    { id: "nav-settings", label: "Settings", hint: "Profile + security", icon: Settings, action: () => navTo("settings"), group: "Navigate", keywords: "profile password telegram 2fa" },
  ];

  const hasResults =
    results &&
    (results.transactions.length > 0 ||
      results.devices.length > 0 ||
      results.intents.length > 0 ||
      results.apiKeys.length > 0 ||
      results.audit.length > 0);

  const showSearch = query.trim().length >= 2;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[15vh] backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl overflow-hidden rounded-lg border border-border bg-popover shadow-2xl shadow-black/50"
            onClick={(e) => e.stopPropagation()}
          >
            <CommandPrimitive
              className="rounded-lg"
              loop
              shouldFilter={!showSearch}
            >
              <div className="flex items-center gap-2 border-b border-border px-3">
                <Search className="size-4 shrink-0 text-muted-foreground" />
                <CommandInput
                  placeholder="Search transactions, devices, intents… or type a command"
                  value={query}
                  onValueChange={setQuery}
                  className="flex-1 border-0 bg-transparent py-3 text-sm text-foreground placeholder:text-muted-foreground focus:ring-0 focus:outline-none"
                />
                {searching && (
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
                )}
                <kbd className="hidden shrink-0 rounded border border-border bg-secondary px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground sm:block">
                  ESC
                </kbd>
              </div>
              <CommandList className="max-h-[420px] overflow-y-auto scrollbar-thin p-1">
                <CommandEmpty className="py-6 text-center text-xs text-muted-foreground">
                  {showSearch
                    ? hasResults
                      ? ""
                      : "No matches across transactions, devices, intents, keys, or audit events."
                    : "No results found."}
                </CommandEmpty>

                {/* Search results take priority when query is 2+ chars */}
                {showSearch ? (
                  <>
                    {results && results.transactions.length > 0 && (
                      <CommandGroup
                        heading={`Transactions (${results.transactions.length})`}
                        className="text-muted-foreground"
                      >
                        {results.transactions.map((t) => (
                          <CommandItem
                            key={`t-${t.id}`}
                            value={`transaction ${t.transactionId} ${t.senderNumber} ${t.platform}`}
                            onSelect={() => openTxn(t.id)}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50">
                              <Receipt className="size-3.5 text-info" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-mono text-xs font-medium text-foreground">
                                  {t.transactionId}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {t.platform}
                                </span>
                              </div>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {t.senderNumber} · {t.transactionType.replace("_", " ")} · {timeAgo(t.createdAt)}
                              </p>
                            </div>
                            <span className="shrink-0 text-mono text-xs font-semibold text-foreground">
                              {formatBDT(t.netAmount)}
                            </span>
                            <CornerDownLeft className="size-3 shrink-0 text-muted-foreground opacity-0 aria-selected:opacity-100" />
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {results && results.devices.length > 0 && (
                      <CommandGroup
                        heading={`Devices (${results.devices.length})`}
                        className="text-muted-foreground"
                      >
                        {results.devices.map((d) => (
                          <CommandItem
                            key={`d-${d.id}`}
                            value={`device ${d.deviceName} ${d.deviceModel || ""}`}
                            onSelect={() => openDevice(d.id)}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50">
                              <Smartphone className="size-3.5 text-success" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-foreground">
                                  {d.deviceName}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {d.deviceModel || "—"}
                                </span>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {d.isPaired ? "Paired" : "Pending"} · {d.isActive ? "Active" : "Inactive"}
                              </p>
                            </div>
                            <CornerDownLeft className="size-3 shrink-0 text-muted-foreground opacity-0 aria-selected:opacity-100" />
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {results && results.intents.length > 0 && (
                      <CommandGroup
                        heading={`Payment intents (${results.intents.length})`}
                        className="text-muted-foreground"
                      >
                        {results.intents.map((i) => (
                          <CommandItem
                            key={`i-${i.id}`}
                            value={`intent ${i.merchantRef || ""} ${i.id} ${i.platform}`}
                            onSelect={() => openIntent(i.id)}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50">
                              <CreditCard className="size-3.5 text-warning" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-mono text-xs font-medium text-foreground">
                                  {i.merchantRef || i.id.slice(-8).toUpperCase()}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {i.platform}
                                </span>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {i.status} · {timeAgo(i.createdAt)}
                              </p>
                            </div>
                            <span className="shrink-0 text-mono text-xs font-semibold text-foreground">
                              {formatBDT(i.netAmount)}
                            </span>
                            <CornerDownLeft className="size-3 shrink-0 text-muted-foreground opacity-0 aria-selected:opacity-100" />
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {results && results.apiKeys.length > 0 && (
                      <CommandGroup
                        heading={`API keys (${results.apiKeys.length})`}
                        className="text-muted-foreground"
                      >
                        {results.apiKeys.map((k) => (
                          <CommandItem
                            key={`k-${k.id}`}
                            value={`apikey ${k.label} ${k.keyPreview}`}
                            onSelect={() => navTo("api-keys")}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50">
                              <KeyRound className="size-3.5 text-info" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-foreground">
                                  {k.label}
                                </span>
                                <span className="text-mono text-[10px] text-muted-foreground">
                                  pgw_live_…{k.keyPreview}
                                </span>
                              </div>
                              <p className="text-[10px] text-muted-foreground">
                                {k.isActive ? "Active" : "Revoked"} · created {timeAgo(k.createdAt)}
                              </p>
                            </div>
                            <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {results && results.audit.length > 0 && (
                      <CommandGroup
                        heading={`Audit events (${results.audit.length})`}
                        className="text-muted-foreground"
                      >
                        {results.audit.map((a) => (
                          <CommandItem
                            key={`a-${a.id}`}
                            value={`audit ${a.action} ${a.message} ${a.category}`}
                            onSelect={openAudit}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50">
                              <Activity
                                className={`size-3.5 ${
                                  a.severity === "error"
                                    ? "text-error"
                                    : a.severity === "warning"
                                      ? "text-warning"
                                      : a.severity === "success"
                                        ? "text-success"
                                        : "text-info"
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-mono text-[10px] font-medium uppercase tracking-wider text-foreground">
                                  {a.action}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  {a.category}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {a.message}
                              </p>
                            </div>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {timeAgo(a.createdAt)}
                            </span>
                            <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}

                    {!hasResults && !searching && (
                      <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                        <Search className="mx-auto mb-2 size-5 text-muted-foreground/60" />
                        No matches found.
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <CommandGroup heading="Navigate" className="text-muted-foreground">
                      {navItems.map((item) => {
                        const Icon = item.icon;
                        return (
                          <CommandItem
                            key={item.id}
                            value={`${item.label} ${item.hint || ""} ${item.keywords || ""}`}
                            onSelect={() => item.action()}
                            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-foreground aria-selected:bg-secondary"
                          >
                            <Icon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="flex-1">{item.label}</span>
                            {item.hint && (
                              <span className="text-[10px] text-muted-foreground">{item.hint}</span>
                            )}
                            <CornerDownLeft className="size-3 text-muted-foreground opacity-0 aria-selected:opacity-100" />
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                    <CommandSeparator className="my-1 bg-border" />
                    <CommandGroup heading="Tips" className="text-muted-foreground">
                      <div className="space-y-1.5 px-2 py-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[9px]">
                            <Command className="inline size-2.5" /> K
                          </kbd>
                          <span>Open this palette anywhere</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[9px]">↑ ↓</kbd>
                          <span>Navigate results</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Hash className="inline size-2.5" />
                          <span>Type 2+ chars to search across all entities</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Zap className="inline size-2.5 text-info" />
                          <span>Search results open the matching detail sheet</span>
                        </div>
                      </div>
                    </CommandGroup>
                  </>
                )}
              </CommandList>
              <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-3 py-1.5 text-[10px] text-muted-foreground">
                <span>
                  {showSearch && results
                    ? `${results.total} result${results.total === 1 ? "" : "s"} across 5 categories`
                    : "LogicPay Command Palette"}
                </span>
                <span className="flex items-center gap-1">
                  <Command className="size-3" /> + K
                </span>
              </div>
            </CommandPrimitive>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
