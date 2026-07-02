"use client";

import { create } from "zustand";

/**
 * Mirror of the `TxnFilters` interface declared in
 * `src/components/gateway/views/transactions-view.tsx`. Re-declared here so
 * the preset store stays standalone (no import from a view file).
 */
export interface TxnFilters {
  platform: string;
  status: string;
  sender: string;
  q: string;
  minAmount: string;
  maxAmount: string;
  from: string;
  to: string;
  deviceId: string;
}

export interface SavedPreset {
  id: string;
  name: string;
  filters: TxnFilters;
  createdAt: string;
  updatedAt: string;
}

interface TxnPresetStore {
  presets: SavedPreset[];
  activePresetId: string | null;
  hydrated: boolean;
  hydrate: () => void;
  addPreset: (name: string, filters: TxnFilters) => SavedPreset;
  updatePreset: (id: string, name: string, filters: TxnFilters) => void;
  deletePreset: (id: string) => void;
  setActive: (id: string | null) => void;
}

const STORAGE_KEY = "gw:txn-presets";
const MAX_PRESETS = 20;

function isSavedPreset(value: unknown): value is SavedPreset {
  if (value == null || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    p.filters != null &&
    typeof p.filters === "object" &&
    typeof p.createdAt === "string" &&
    typeof p.updatedAt === "string"
  );
}

function readFromStorage(): SavedPreset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedPreset).slice(0, MAX_PRESETS);
  } catch {
    return [];
  }
}

function writeToStorage(presets: SavedPreset[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore quota / private-mode errors — presets are non-critical UX sugar.
  }
}

function newId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  // Fallback for very old browsers / non-secure contexts.
  return `preset_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const useTxnPresetStore = create<TxnPresetStore>((set, get) => ({
  presets: [],
  activePresetId: null,
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    set({ presets: readFromStorage(), hydrated: true });
  },

  addPreset: (name, filters) => {
    const now = new Date().toISOString();
    const preset: SavedPreset = {
      id: newId(),
      name: name.slice(0, 40),
      filters: { ...filters },
      createdAt: now,
      updatedAt: now,
    };
    // Newest first; cap at MAX_PRESETS (drop oldest).
    const next = [preset, ...get().presets].slice(0, MAX_PRESETS);
    writeToStorage(next);
    set({ presets: next });
    return preset;
  },

  updatePreset: (id, name, filters) => {
    const now = new Date().toISOString();
    const next = get().presets.map((p) =>
      p.id === id
        ? {
            ...p,
            name: name.slice(0, 40),
            filters: { ...filters },
            updatedAt: now,
          }
        : p,
    );
    writeToStorage(next);
    set({ presets: next });
  },

  deletePreset: (id) => {
    const next = get().presets.filter((p) => p.id !== id);
    writeToStorage(next);
    set((s) => ({
      presets: next,
      activePresetId: s.activePresetId === id ? null : s.activePresetId,
    }));
  },

  setActive: (id) => set({ activePresetId: id }),
}));
