"use client";

import { useCallback, useEffect } from "react";
import { useAppStore, type AppView } from "@/lib/stores/app-store";

interface SessionResponse {
  setupCompleted: boolean;
  authenticated: boolean;
  admin: { id: string; email: string; name: string } | null;
}

interface SupremeSessionResponse {
  authenticated: boolean;
  admin: { id: string; username: string; fullName: string } | null;
}

/**
 * Public views that are valid BEFORE setup is completed (i.e. first-run /
 * marketing surfaces). New visitors default to `"landing"`.
 */
const PRE_SETUP_VIEWS: AppView[] = [
  "landing",
  "signup",
  "supreme-login",
  "supreme-verify-2fa",
];

/**
 * Public / pre-auth views valid when setup IS completed but the visitor is
 * not authenticated. Lets the landing page + signup wizard remain visible
 * alongside the regular login + 2FA flow.
 */
const PUBLIC_AUTH_VIEWS: AppView[] = [
  "landing",
  "signup",
  "login",
  "verify-2fa",
  "supreme-login",
  "supreme-verify-2fa",
];

/**
 * Authenticated tenant-admin dashboard views. If the session has an admin
 * and the current view isn't in this list, we send them to the overview.
 */
const DASHBOARD_VIEWS: AppView[] = [
  "overview",
  "insights",
  "transactions",
  "devices",
  "api-keys",
  "payment-intents",
  "webhooks",
  "audit-log",
  "reports",
  "documentation",
  "download",
  "settings",
];

/**
 * Authenticated supreme-admin control panel views. If a supreme session is
 * active and the current view isn't in this list, we send them to the
 * supreme overview.
 */
const SUPREME_VIEWS: AppView[] = [
  "supreme-overview",
  "supreme-tenants",
  "supreme-logs",
  "supreme-builds",
  "supreme-config",
];

/**
 * Bootstraps the auth state from the backend on mount and exposes
 * a rebootstrap() to refresh after login/logout/setup.
 *
 * Checks BOTH the tenant session (`/api/auth/session`) AND the supreme
 * session (`/api/supreme/session`) on every bootstrap. Supreme auth takes
 * precedence for view reconciliation when both are present (supreme admins
 * impersonating a tenant is a future feature — for now, a supreme session
 * always shows the supreme panel).
 */
export function useBootstrap() {
  const bootstrapped = useAppStore((s) => s.bootstrapped);
  const setBootstrapped = useAppStore((s) => s.setBootstrapped);
  const setSetupCompleted = useAppStore((s) => s.setSetupCompleted);
  const setAdmin = useAppStore((s) => s.setAdmin);
  const setView = useAppStore((s) => s.setView);
  const tick = useAppStore((s) => s.tick);
  const setSupremeAdmin = useAppStore((s) => s.setSupremeAdmin);
  const setAuthMode = useAppStore((s) => s.setAuthMode);

  const bootstrap = useCallback(async () => {
    // Fetch both sessions in parallel for a snappy bootstrap.
    const [tenantRes, supremeRes] = await Promise.all([
      fetch("/api/auth/session", { cache: "no-store" }).catch(() => null),
      fetch("/api/supreme/session", { cache: "no-store" }).catch(() => null),
    ]);

    let tenantData: SessionResponse = {
      setupCompleted: false,
      authenticated: false,
      admin: null,
    };
    let supremeData: SupremeSessionResponse = {
      authenticated: false,
      admin: null,
    };

    try {
      if (tenantRes?.ok) tenantData = (await tenantRes.json()) as SessionResponse;
    } catch {
      /* ignore JSON parse errors */
    }
    try {
      if (supremeRes?.ok)
        supremeData = (await supremeRes.json()) as SupremeSessionResponse;
    } catch {
      /* ignore JSON parse errors */
    }

    setSetupCompleted(!!tenantData.setupCompleted);
    setAdmin(tenantData.admin);
    setSupremeAdmin(supremeData.admin);
    setAuthMode(
      supremeData.admin ? "supreme" : tenantData.admin ? "tenant" : null,
    );
    setBootstrapped(true);

    // Reconcile the view with the auth state so a page reload doesn't
    // leave an authenticated user stranded on a public surface (or vice
    // versa). Supreme auth takes precedence.
    const currentView = useAppStore.getState().view;

    if (supremeData.admin) {
      // Supreme admin authenticated — must be on a supreme view.
      if (!SUPREME_VIEWS.includes(currentView)) {
        setView("supreme-overview");
      }
    } else if (tenantData.admin) {
      // Tenant admin authenticated — must be on a dashboard view.
      if (!DASHBOARD_VIEWS.includes(currentView)) {
        setView("overview");
      }
    } else if (!tenantData.setupCompleted) {
      // Pre-setup — public marketing surfaces. Default new visitors to
      // the landing page. "setup" is also tolerated so the legacy
      // SetupWizard flow keeps working for first-run admin bootstrap.
      if (!PRE_SETUP_VIEWS.includes(currentView) && currentView !== "setup") {
        setView("landing");
      }
    } else {
      // Setup completed but not authenticated — allow public/auth views,
      // otherwise default to the public landing page (marketing surface
      // with links to both login and signup). We intentionally do NOT
      // auto-redirect to login here — visitors should be able to discover
      // the service, see screenshots, and then choose to sign in or sign up.
      if (!PUBLIC_AUTH_VIEWS.includes(currentView)) {
        setView("landing");
      }
    }
  }, [
    setBootstrapped,
    setSetupCompleted,
    setAdmin,
    setSupremeAdmin,
    setAuthMode,
    setView,
  ]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // Live clock — tick every second
  useEffect(() => {
    const id = setInterval(() => tick(), 1000);
    return () => clearInterval(id);
  }, [tick]);

  return { bootstrapped, rebootstrap: bootstrap };
}
