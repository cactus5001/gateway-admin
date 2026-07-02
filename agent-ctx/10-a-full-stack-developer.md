# Task 10-a — full-stack-developer (rebrand)

## Task
Rebrand the app from "Gateway Admin — bKash/Nagad" to "LogicPay" with the
"LogicPay Obsidian" design system. Five files in scope: globals.css,
logo.tsx, app-store.ts, app-shell.tsx, use-bootstrap.ts.

## Work Log
- Read /home/z/my-project/worklog.md to absorb prior context. Critically:
  Task 9 fixed 13 broken `hsl(var(--hex))` patterns in globals.css by
  rewriting them as `color-mix(in srgb, ...)`. These MUST be preserved —
  only the variable *values* in :root / html.light were to be touched.
- Confirmed `/public/logicpay-logo.png` exists (399 KB).
- Confirmed `GatewayLogo` / `GatewayMark` are imported by page.tsx,
  app-shell.tsx, setup-wizard.tsx, login-view.tsx, verify-2fa.tsx — all
  must continue to resolve after the logo.tsx rewrite.

### 1. `src/app/globals.css`
- Updated `:root` dark theme to LogicPay Obsidian palette:
  - `--background: #080808`, `--foreground: #F0F0F0`
  - `--card: #101010`, `--popover: #181818`
  - `--secondary: #141414`, `--muted: #141414`, `--muted-foreground: #7A7A7A`
  - `--accent: #141414` (kept in sync with secondary)
  - `--border: #1E1E1E`, `--input: #141414`, `--ring: #333333`
  - `--primary-foreground: #080808` (kept in sync with new background)
  - Sidebar vars updated analogously (--sidebar, --sidebar-foreground,
    --sidebar-accent, --sidebar-accent-foreground, --sidebar-border,
    --sidebar-ring, --sidebar-primary-foreground).
  - Added `--brand-teal: #00D4AA`, `--brand-blue: #0070F3`,
    `--cta-gradient: linear-gradient(135deg, #00D4AA, #0070F3)`.
  - Preserved `--bkash: #E2136E`, `--nagad: #F37021`, `--success`,
    `--warning`, `--error`, `--info` as-is.
- Added the same brand vars to `html.light` (background #FAFAF9 and
  foreground #18181B kept as instructed).
- Verified all 23 existing `color-mix(in srgb, ...)` patterns from Task 9
  remain intact (count via ripgrep). Zero `hsl(var(--` patterns.
- Added three new utility classes (after the Task 5-c block, before the
  prefers-reduced-motion rule):
  - `.cta-gradient-bg` — `background: var(--cta-gradient)`
  - `.cta-gradient-text` — gradient as background-clip text with
    `-webkit-text-fill-color: transparent` (same valid pattern as
    `.metric-value-gradient`, no `hsl(var())`).
  - `.brand-glow` — `box-shadow: 0 0 40px rgba(0, 212, 170, 0.08)`

### 2. `src/components/gateway/logo.tsx`
- Full rewrite. New exports:
  - `LogicPayMark({ size = 32, className })` — rounded square with
    `cta-gradient-bg brand-glow` classes, white lucide `Zap` glyph
    (filled, strokeWidth 2.2) scaled to 55% of the mark size.
  - `LogicPayWordmark({ collapsed = false, size = 32, className })` —
    mark + "LogicPay" in Geist 600 weight (via inline `fontFamily` +
    `fontWeight` styles on `var(--font-geist-sans)`) with a small
    "Payment Gateway" subtitle in `text-muted-foreground`.
  - `LogicPayFullLogo({ collapsed = false, className })` — renders
    `/logicpay-logo.png` (h-9 w-9 rounded-lg object-cover) next to the
    "LogicPay" wordmark, for landing/login hero use.
  - `GatewayLogo` (legacy alias, @deprecated) — renders `LogicPayWordmark`
    with the same `({ collapsed, className })` signature.
  - `GatewayMark` (legacy alias, @deprecated) — renders `LogicPayMark`
    at size 32 with the same `({ className })` signature.
- All five existing importers continue to resolve.

### 3. `src/lib/stores/app-store.ts`
- Extended `AppView` union with 9 new values (all existing kept):
  `landing`, `signup`, `supreme-login`, `supreme-verify-2fa`,
  `supreme-overview`, `supreme-tenants`, `supreme-logs`,
  `supreme-builds`, `supreme-config`.
- Added `AuthMode` type = `"tenant" | "supreme" | null`.
- Added `SupremeAdminInfo` interface
  `{ id, username, fullName }`.
- Extended `AppState` with:
  - `authMode: AuthMode` (default `null`)
  - `setAuthMode: (m: AuthMode) => void`
  - `supremeAdmin: SupremeAdminInfo | null` (default `null`)
  - `setSupremeAdmin: (a: SupremeAdminInfo | null) => void`
- Default `view` stays `"setup"` (the page.tsx router + use-bootstrap
  reconcile to landing/login/dashboard as needed).

### 4. `src/components/gateway/app-shell.tsx`
- Replaced `GatewayLogo` import with `LogicPayWordmark` import.
- Swapped `<GatewayLogo collapsed={sidebarCollapsed} />` →
  `<LogicPayWordmark collapsed={sidebarCollapsed} />` in the desktop
  sidebar header (line ~537).
- Swapped `<GatewayLogo />` → `<LogicPayWordmark />` in the mobile
  sidebar header (line ~568).
- All 12 nav items, SidebarNav behavior, SidebarFooter (admin info),
  QuickStatsContent, CommandPaletteHint, theme toggle, hash deep-link
  routing, and the top progress bar are unchanged.
- Top bar already shows `VIEW_TITLES[view]` (current view name) — no
  "Gateway Admin" text was present there, so nothing to swap.
- Sidebar footer already renders admin avatar + name + email (no
  wordmark) — nothing to swap there either.

### 5. `src/components/gateway/use-bootstrap.ts`
- Imported `type AppView` from the store.
- Extracted three named constant arrays at module scope for clarity:
  - `PRE_SETUP_VIEWS` — `["landing", "signup", "supreme-login",
     "supreme-verify-2fa"]`. Valid when `!setupCompleted`.
  - `PUBLIC_AUTH_VIEWS` — adds `"login"` and `"verify-2fa"` to the
    above. Valid when `setupCompleted && !admin`.
  - `DASHBOARD_VIEWS` — the 12 authenticated tenant-admin views
    (overview, insights, transactions, devices, api-keys,
    payment-intents, webhooks, audit-log, reports, documentation,
    download, settings). Added `insights` and `reports` which were
    missing from the original inline list.
- New reconciliation logic:
  - `!setupCompleted` → keep view if it's in PRE_SETUP_VIEWS or is
    `"setup"` (legacy SetupWizard compatibility for Task 11's page.tsx
    rewrite); otherwise set to `"landing"`. New visitors (default
    `view = "setup"` from the store) stay on `"setup"` for now so the
    current page.tsx still renders SetupWizard correctly — Task 11
    will dispatch `"setup"` → landing/signup as needed.
  - `setupCompleted && !admin` → keep view if in PUBLIC_AUTH_VIEWS;
    otherwise `"login"`.
  - `admin` (authenticated) → keep view if in DASHBOARD_VIEWS;
    otherwise `"overview"`.

## QA Results
- `bun run lint` → **0 errors, 0 warnings** (final pass). One transient
  warning about an unused `@next/next/no-img-element` eslint-disable
  directive in logo.tsx was removed (local static asset doesn't trigger
  the rule).
- Verified all 5 prior `GatewayLogo` / `GatewayMark` importers still
  resolve via the legacy aliases.
- Dev log shows `✓ Compiled in 189ms` and `GET / 200` — the app boots
  cleanly. Pre-existing Prisma "Engine is not yet connected" errors on
  `/api/stats/overview` are unrelated to this task (transient startup
  race in the stats route's auth-guard).

## Stage Summary
- Files modified (5):
  1. `src/app/globals.css` — LogicPay Obsidian palette + 3 new brand
     utility classes (.cta-gradient-bg, .cta-gradient-text, .brand-glow).
     Task 9 color-mix fixes preserved intact.
  2. `src/components/gateway/logo.tsx` — full rewrite with
     `LogicPayMark`, `LogicPayWordmark`, `LogicPayFullLogo` plus legacy
     `GatewayLogo` / `GatewayMark` aliases for backward compat.
  3. `src/lib/stores/app-store.ts` — AppView extended with 9 new views;
     added `authMode` + `supremeAdmin` state slices.
  4. `src/components/gateway/app-shell.tsx` — sidebar header (desktop +
     mobile) swapped to `LogicPayWordmark`; all nav items and behavior
     intact.
  5. `src/components/gateway/use-bootstrap.ts` — view reconciliation now
     defaults pre-setup visitors to `"landing"` (with `"setup"` tolerated
     for legacy compatibility until Task 11); unauthenticated users can
     remain on `"landing"`; existing authenticated dashboard flow
     unchanged.
- Decisions:
  - Kept `GatewayLogo` / `GatewayMark` as deprecated aliases (rather
    than updating all 5 callers in this task) to keep the blast radius
    small and avoid touching files outside the assigned scope
    (setup-wizard.tsx / login-view.tsx / verify-2fa.tsx / page.tsx are
    not in my assigned file list).
  - Used a lucide `Zap` glyph (filled, white) inside the LogicPayMark
    rather than a custom "L" SVG — gives a recognizable lightning-bolt
    mark with zero new asset dependencies and crisp scaling.
  - Tolerated `view === "setup"` in the pre-setup branch so the current
    page.tsx (which renders SetupWizard when `!setupCompleted`) keeps
    working unchanged until Task 11 rewrites the router.
  - Added `insights` and `reports` to the authenticated DASHBOARD_VIEWS
    list (they were missing from the original inline array — likely an
    oversight when those views were added in Tasks 5-a/5-b).
