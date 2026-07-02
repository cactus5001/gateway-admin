"use client";

import { create } from "zustand";

export type AppView =
  // existing tenant/admin views
  | "setup"
  | "login"
  | "verify-2fa"
  | "overview"
  | "insights"
  | "transactions"
  | "devices"
  | "api-keys"
  | "payment-intents"
  | "webhooks"
  | "audit-log"
  | "reports"
  | "documentation"
  | "download"
  | "settings"
  // LogicPay public + business-registration views
  | "landing"
  | "signup"
  // Supreme admin (platform-operator) views
  | "supreme-login"
  | "supreme-verify-2fa"
  | "supreme-overview"
  | "supreme-tenants"
  | "supreme-logs"
  | "supreme-builds"
  | "supreme-config";

/** Which auth surface the user is interacting with. */
export type AuthMode = "tenant" | "supreme" | null;

export interface AdminInfo {
  id: string;
  email: string;
  name: string;
}

/** Supreme (platform-operator) admin shape — distinct from tenant AdminInfo. */
export interface SupremeAdminInfo {
  id: string;
  username: string;
  fullName: string;
}

interface AppState {
  // routing
  view: AppView;
  setView: (v: AppView) => void;

  // sidebar collapse
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;

  // auth
  bootstrapped: boolean;
  setupCompleted: boolean;
  admin: AdminInfo | null;
  pending2faEmail: string | null;
  pendingDevCode: string | null;

  setBootstrapped: (b: boolean) => void;
  setSetupCompleted: (b: boolean) => void;
  setAdmin: (a: AdminInfo | null) => void;
  setPending2faEmail: (e: string | null) => void;
  setPendingDevCode: (c: string | null) => void;

  // auth mode — "tenant" for normal tenant admins, "supreme" for
  // platform operators, null when on a public surface (landing/signup).
  authMode: AuthMode;
  setAuthMode: (m: AuthMode) => void;

  // supreme admin session (parallel to `admin` for tenant auth)
  supremeAdmin: SupremeAdminInfo | null;
  setSupremeAdmin: (a: SupremeAdminInfo | null) => void;

  // live clock
  now: number;
  tick: () => void;

  // global realtime feed flag
  realtimeConnected: boolean;
  setRealtimeConnected: (b: boolean) => void;

  // cross-view filter handoff (e.g. "view transactions for this device")
  pendingTxnDeviceId: string | null;
  setPendingTxnDeviceId: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // default view is "landing" — every new visitor (authenticated or not)
  // starts on the public marketing landing page. use-bootstrap reconciles
  // this to login / dashboard / supreme panel as appropriate after session
  // check, but unauthenticated visitors stay on the landing page.
  view: "landing",
  setView: (v) => set({ view: v }),

  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  bootstrapped: false,
  setupCompleted: false,
  admin: null,
  pending2faEmail: null,
  pendingDevCode: null,

  setBootstrapped: (b) => set({ bootstrapped: b }),
  setSetupCompleted: (b) => set({ setupCompleted: b }),
  setAdmin: (a) => set({ admin: a }),
  setPending2faEmail: (e) => set({ pending2faEmail: e }),
  setPendingDevCode: (c) => set({ pendingDevCode: c }),

  authMode: null,
  setAuthMode: (m) => set({ authMode: m }),

  supremeAdmin: null,
  setSupremeAdmin: (a) => set({ supremeAdmin: a }),

  now: Date.now(),
  tick: () => set({ now: Date.now() }),

  realtimeConnected: false,
  setRealtimeConnected: (b) => set({ realtimeConnected: b }),

  pendingTxnDeviceId: null,
  setPendingTxnDeviceId: (id) => set({ pendingTxnDeviceId: id }),
}));
