"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Command,
  Keyboard,
  Moon,
  Sun,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAppStore, type AppView } from "@/lib/stores/app-store";

interface ShortcutItem {
  keys: string[];
  label: string;
  group: string;
}

const SHORTCUTS: ShortcutItem[] = [
  { keys: ["⌘", "K"], label: "Open command palette", group: "Global" },
  { keys: ["?"], label: "Show this help", group: "Global" },
  { keys: ["T"], label: "Toggle dark / light theme", group: "Global" },
  { keys: ["Esc"], label: "Close dialogs / panels", group: "Global" },
  { keys: ["1"], label: "Go to Overview", group: "Navigation" },
  { keys: ["2"], label: "Go to Transactions", group: "Navigation" },
  { keys: ["3"], label: "Go to Devices", group: "Navigation" },
  { keys: ["4"], label: "Go to Payment Intents", group: "Navigation" },
  { keys: ["5"], label: "Go to API Keys", group: "Navigation" },
  { keys: ["6"], label: "Go to Webhooks", group: "Navigation" },
  { keys: ["7"], label: "Go to Activity Log", group: "Navigation" },
  { keys: ["8"], label: "Go to Documentation", group: "Navigation" },
  { keys: ["9"], label: "Go to Settings", group: "Navigation" },
];

const NUM_VIEW_MAP: Record<string, AppView> = {
  "1": "overview",
  "2": "transactions",
  "3": "devices",
  "4": "payment-intents",
  "5": "api-keys",
  "6": "webhooks",
  "7": "audit-log",
  "8": "documentation",
  "9": "settings",
};

export function KeyboardShortcuts() {
  const [open, setOpen] = useState(false);
  const setView = useAppStore((s) => s.setView);

  const toggleTheme = useCallback(() => {
    const current = document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.classList.toggle("light", next === "light");
    localStorage.setItem("gw-theme", next);
  }, []);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      // Don't intercept when typing in inputs
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;

      // ⌘K / Ctrl+K — command palette (handled by CommandPalette, skip here)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        return;
      }

      // "?" — toggle help (Shift + /)
      if (e.key === "?" && !isTyping) {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }

      // Escape — close help
      if (e.key === "Escape" && open) {
        setOpen(false);
        return;
      }

      if (isTyping) return;

      // "T" — toggle theme
      if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleTheme();
        return;
      }

      // 1-9 — navigate
      if (NUM_VIEW_MAP[e.key]) {
        e.preventDefault();
        setView(NUM_VIEW_MAP[e.key]);
        return;
      }
    }

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, setView, toggleTheme]);

  const groups = Array.from(new Set(SHORTCUTS.map((s) => s.group)));

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Keyboard shortcuts"
        className="flex size-8 items-center justify-center rounded-md border border-border bg-secondary/40 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <Keyboard className="size-3.5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg gap-0 border-border bg-card p-0">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Keyboard className="size-4 text-muted-foreground" />
              Keyboard shortcuts
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Press <kbd className="rounded border border-border bg-secondary px-1 py-0.5 text-[10px]">?</kbd> anytime to toggle this panel.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto scrollbar-thin px-6 py-4">
            {groups.map((group) => (
              <div key={group} className="mb-5 last:mb-0">
                <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group}
                </h3>
                <div className="space-y-1">
                  {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 transition-colors hover:bg-secondary/40"
                    >
                      <span className="text-sm text-foreground">{s.label}</span>
                      <div className="flex items-center gap-1">
                        {s.keys.map((k, i) => (
                          <kbd
                            key={i}
                            className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-border px-6 py-3">
            <p className="text-center text-[10px] text-muted-foreground">
              Shortcuts are disabled while typing in input fields.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
