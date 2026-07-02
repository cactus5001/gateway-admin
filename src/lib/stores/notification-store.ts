"use client";

import { create } from "zustand";

export interface NotificationItem {
  id: string;
  category: string;
  action: string;
  severity: "info" | "success" | "warning" | "error";
  message: string;
  createdAt: string;
  isNew?: boolean;
}

/** Auth-related actions that get the "Security" badge */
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

interface NotificationState {
  items: NotificationItem[];
  lastSeenAt: string | null;
  hydrated: boolean;
  readIds: Set<string>;

  setItems: (items: NotificationItem[]) => void;
  prependItem: (item: NotificationItem) => void;
  markAllSeen: () => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  hydrate: () => void;
  clear: () => void;
}

const STORAGE_KEY_SEEN = "gw-notif-last-seen";
const STORAGE_KEY_READ = "gw-notif-read-ids";
const MAX_ITEMS = 50;

/** Check if an event should be tagged as Security */
export function isSecurityEvent(item: NotificationItem): boolean {
  if (item.category === "auth" || item.category === "admin") return true;
  if (SECURITY_ACTIONS.has(item.action)) return true;
  return false;
}

/** Resolve the filter category for a notification */
export type FilterTab = "all" | "security" | "transactions" | "devices" | "system";

export function resolveFilterCategory(item: NotificationItem): FilterTab {
  if (isSecurityEvent(item)) return "security";
  if (item.category === "transaction") return "transactions";
  if (item.category === "device") return "devices";
  return "system";
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  lastSeenAt: null,
  hydrated: false,
  readIds: new Set<string>(),

  setItems: (items) =>
    set((s) => {
      // Merge: keep any locally-prepended items that aren't in the server list,
      // then append the server items, dedup by id, cap at MAX_ITEMS.
      const serverIds = new Set(items.map((i) => i.id));
      const localOnly = s.items.filter((i) => !serverIds.has(i.id) && i.isNew);
      const merged = [...localOnly, ...items].slice(0, MAX_ITEMS);
      return { items: merged };
    }),

  prependItem: (item) =>
    set((s) => {
      // Don't duplicate
      if (s.items.some((i) => i.id === item.id)) return s;
      return {
        items: [{ ...item, isNew: true }, ...s.items].slice(0, MAX_ITEMS),
      };
    }),

  markAllSeen: () => {
    const now = new Date().toISOString();
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_SEEN, now);
    }
    set((s) => ({
      lastSeenAt: now,
      items: s.items.map((i) => ({ ...i, isNew: false })),
    }));
  },

  markRead: (id) => {
    set((s) => {
      const next = new Set(s.readIds);
      next.add(id);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(STORAGE_KEY_READ, JSON.stringify([...next]));
        } catch {
          /* quota exceeded — swallow */
        }
      }
      return { readIds: next };
    });
  },

  markAllRead: () => {
    set((s) => {
      const next = new Set(s.readIds);
      for (const item of s.items) next.add(item.id);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(STORAGE_KEY_READ, JSON.stringify([...next]));
        } catch {
          /* quota exceeded — swallow */
        }
      }
      return { readIds: next };
    });
  },

  hydrate: () => {
    if (get().hydrated) return;
    let lastSeen: string | null = null;
    let readIds = new Set<string>();
    if (typeof window !== "undefined") {
      lastSeen = localStorage.getItem(STORAGE_KEY_SEEN);
      try {
        const raw = localStorage.getItem(STORAGE_KEY_READ);
        if (raw) {
          const parsed = JSON.parse(raw) as string[];
          readIds = new Set(parsed);
        }
      } catch {
        /* corrupt — start fresh */
      }
    }
    set({ lastSeenAt: lastSeen, hydrated: true, readIds });
  },

  clear: () => set({ items: [] }),
}));
