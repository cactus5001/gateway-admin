"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAppStore } from "@/lib/stores/app-store";
import { useBootstrap } from "@/components/gateway/use-bootstrap";
import { LogicPayImageLogo } from "@/components/gateway/logo";
import { SetupWizard } from "@/components/gateway/views/setup-wizard";
import { LoginView } from "@/components/gateway/views/login-view";
import { Verify2faView } from "@/components/gateway/views/verify-2fa";
import { AppShell } from "@/components/gateway/app-shell";
import { OverviewView } from "@/components/gateway/views/overview-view";
import { TransactionsView } from "@/components/gateway/views/transactions-view";
import { DevicesView } from "@/components/gateway/views/devices-view";
import { ApiKeysView } from "@/components/gateway/views/api-keys-view";
import { PaymentIntentsView } from "@/components/gateway/views/payment-intents-view";
import { DocumentationView } from "@/components/gateway/views/documentation-view";
import { DownloadView } from "@/components/gateway/views/download-view";
import { SettingsView } from "@/components/gateway/views/settings-view";
import { WebhooksView } from "@/components/gateway/views/webhooks-view";
import { AuditLogView } from "@/components/gateway/views/audit-log-view";
import { ReportsView } from "@/components/gateway/views/reports-view";
import { InsightsView } from "@/components/gateway/views/insights-view";

// LogicPay B2B SaaS views
import { LandingView } from "@/components/gateway/views/landing-view";
import { SignupView } from "@/components/gateway/views/signup-view";

// Supreme Control Panel views
import { SupremeLoginView } from "@/components/gateway/views/supreme-login-view";
import { SupremeVerify2faView } from "@/components/gateway/views/supreme-verify-2fa-view";
import { SupremeShell } from "@/components/gateway/views/supreme-shell";
import { SupremeOverviewView } from "@/components/gateway/views/supreme-overview-view";
import { SupremeTenantsView } from "@/components/gateway/views/supreme-tenants-view";
import { SupremeLogsView } from "@/components/gateway/views/supreme-logs-view";
import { SupremeBuildsView } from "@/components/gateway/views/supreme-builds-view";

function FullScreenLoader() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-8 overflow-hidden bg-background">
      {/* Animated radial gradient background */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255,255,255,0.06) 0%, transparent 60%)",
        }}
        animate={{
          scale: [1, 1.15, 1],
          opacity: [0.5, 0.8, 0.5],
        }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Logo with fade in/out pulse */}
      <motion.div
        animate={{ opacity: [0.15, 1, 0.15] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
      >
        <LogicPayImageLogo height={56} />
      </motion.div>
      {/* Loading label with shimmering tracking */}
      <motion.p
        className="relative text-[10px] font-medium uppercase tracking-[0.5em] text-muted-foreground"
        animate={{ opacity: [0.3, 0.7, 0.3] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
      >
        Initializing
      </motion.p>
    </div>
  );
}

function GatewayApp() {
  const { bootstrapped, rebootstrap } = useBootstrap();
  const [forceRebootstrap, setForceRebootstrap] = useState(0);

  // Allow sidebar logout to trigger re-bootstrap via custom event
  useEffect(() => {
    const handler = () => {
      rebootstrap();
      setForceRebootstrap((n) => n + 1);
    };
    window.addEventListener("gw:rebootstrap", handler);
    return () => window.removeEventListener("gw:rebootstrap", handler);
  }, [rebootstrap]);

  const setupCompleted = useAppStore((s) => s.setupCompleted);
  const admin = useAppStore((s) => s.admin);
  const supremeAdmin = useAppStore((s) => s.supremeAdmin);
  const authMode = useAppStore((s) => s.authMode);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);

  if (!bootstrapped) return <FullScreenLoader />;

  // ───────────────────────────────────────────────────────────────
  // SUPREME ADMIN ROUTING — takes precedence over tenant auth.
  // A supreme session always shows the Supreme Control Panel.
  // ───────────────────────────────────────────────────────────────
  if (authMode === "supreme" || supremeAdmin) {
    // Pending supreme 2FA verification
    if (view === "supreme-verify-2fa" && !supremeAdmin) {
      return (
        <SupremeVerify2faView
          key={`supreme-verify-${forceRebootstrap}`}
          onComplete={rebootstrap}
          onBackToLogin={() => setView("supreme-login")}
        />
      );
    }
    // Supreme login screen
    if (view === "supreme-login" && !supremeAdmin) {
      return (
        <SupremeLoginView
          key={`supreme-login-${forceRebootstrap}`}
          onComplete={rebootstrap}
        />
      );
    }
    // Authenticated supreme admin — render the Supreme Shell with the
    // active sub-view.
    if (supremeAdmin) {
      return (
        <SupremeShell>
          {view === "supreme-overview" && <SupremeOverviewView />}
          {view === "supreme-tenants" && <SupremeTenantsView />}
          {view === "supreme-logs" && <SupremeLogsView />}
          {view === "supreme-builds" && <SupremeBuildsView />}
          {view === "supreme-config" && (
            <div className="flex min-h-[60vh] items-center justify-center text-muted-foreground">
              System Configuration view — coming soon.
            </div>
          )}
        </SupremeShell>
      );
    }
  }

  // ───────────────────────────────────────────────────────────────
  // PUBLIC PRE-SETUP ROUTING — first-run visitors see the landing
  // page (LogicPay marketing). The legacy SetupWizard is still shown
  // when `view === "setup"` so the original first-admin bootstrap
  // flow keeps working.
  // ───────────────────────────────────────────────────────────────
  if (!setupCompleted) {
    if (view === "landing") {
      return <LandingView key={`landing-${forceRebootstrap}`} />;
    }
    if (view === "signup") {
      return <SignupView key={`signup-${forceRebootstrap}`} />;
    }
    if (view === "supreme-login") {
      return (
        <SupremeLoginView
          key={`supreme-login-${forceRebootstrap}`}
          onComplete={rebootstrap}
        />
      );
    }
    if (view === "supreme-verify-2fa") {
      return (
        <SupremeVerify2faView
          key={`supreme-verify-${forceRebootstrap}`}
          onComplete={rebootstrap}
          onBackToLogin={() => setView("supreme-login")}
        />
      );
    }
    // Default pre-setup fallback: the SetupWizard (first-run admin bootstrap).
    return (
      <SetupWizard
        key={`setup-${forceRebootstrap}`}
        onComplete={rebootstrap}
      />
    );
  }

  // ───────────────────────────────────────────────────────────────
  // PUBLIC POST-SETUP ROUTING — setup is done but visitor may not be
  // authenticated. Landing + Signup + Supreme login remain accessible.
  // ───────────────────────────────────────────────────────────────
  if (!admin && !supremeAdmin) {
    if (view === "landing") {
      return <LandingView key={`landing-${forceRebootstrap}`} />;
    }
    if (view === "signup") {
      return <SignupView key={`signup-${forceRebootstrap}`} />;
    }
    if (view === "supreme-login") {
      return (
        <SupremeLoginView
          key={`supreme-login-${forceRebootstrap}`}
          onComplete={rebootstrap}
        />
      );
    }
    if (view === "supreme-verify-2fa") {
      return (
        <SupremeVerify2faView
          key={`supreme-verify-${forceRebootstrap}`}
          onComplete={rebootstrap}
          onBackToLogin={() => setView("supreme-login")}
        />
      );
    }
    if (view === "verify-2fa") {
      return (
        <Verify2faView
          key={`verify-${forceRebootstrap}`}
          onComplete={rebootstrap}
          onBackToLogin={() => setView("login")}
        />
      );
    }
    // Default unauthenticated fallback: login.
    return (
      <LoginView key={`login-${forceRebootstrap}`} onComplete={rebootstrap} />
    );
  }

  // ───────────────────────────────────────────────────────────────
  // AUTHENTICATED TENANT ADMIN — dashboard shell with active view.
  // ───────────────────────────────────────────────────────────────
  return (
    <AppShell>
      {view === "overview" && <OverviewView />}
      {view === "insights" && <InsightsView />}
      {view === "transactions" && <TransactionsView />}
      {view === "devices" && <DevicesView />}
      {view === "payment-intents" && <PaymentIntentsView />}
      {view === "api-keys" && <ApiKeysView />}
      {view === "webhooks" && <WebhooksView />}
      {view === "audit-log" && <AuditLogView />}
      {view === "reports" && <ReportsView />}
      {view === "documentation" && <DocumentationView />}
      {view === "download" && <DownloadView />}
      {view === "settings" && <SettingsView />}
    </AppShell>
  );
}

export default function Home() {
  return <GatewayApp />;
}
