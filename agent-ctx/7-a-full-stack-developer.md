# Task 7-a — full-stack-developer (Z.ai Code)

## Task
Settings Security Center — Active Sessions Manager, 2FA Stats, Login History chart, Password Strength Meter, Security Health Score.

## Inputs read (from prior agents' work)
- `/home/z/my-project/worklog.md` — last ~250 lines. Confirmed the project is a bKash/Nagad payment gateway admin ("Obsidian Terminal" dark theme) with signed HMAC cookies (`gw_auth` 24h + `gw_pending_2fa` 5m), bcrypt-hashed 2FA codes, Telegram delivery with sandbox UI fallback. Prior phases delivered 10 views + 3 detail sheets + presets + bulk ops + global search.
- `src/lib/auth-guard.ts` — `requireAdmin()` returns `{ admin, response }`; 401 on unauth.
- `src/lib/audit-event.ts` — `recordAuditEvent(input)` + `extractRequestMeta(req)` helpers.
- `src/lib/session.ts` — `getAuthPayload()` for cookie introspection. Confirmed `gw_auth` payload is `{ adminId, email, name, issuedAt, expiresAt }` (NO 2FA session id — by design).
- `src/lib/format.ts` — `timeAgo`, `formatDateTime`, `formatCountdown` exports.
- `src/lib/db.ts` — prisma client + stale-instance detection.
- `prisma/schema.prisma` — `AdminProfile`, `TwoFaSession` (id, adminId, codeHash, createdAt, expiresAt, isConsumed, attemptCount, ipAddress, userAgent, createdAtIso), `AuditEvent` (category, action, severity, createdAt, ipAddress, userAgent, actorId, targetId, targetType).
- `src/components/gateway/views/settings-view.tsx` — full existing 501-line implementation (Profile, Telegram 2FA, Change Password, Security Overview + self-unlock).
- `src/components/gateway/primitives.tsx` — confirmed `EmptyState`, `CardSkeleton`, `PlatformPill`, `LivePill` exports.
- `src/app/api/auth/login/route.ts` + `verify-2fa/route.ts` — full set of `auth`-category audit actions emitted (login.failed, login.locked, login.account_locked, login.2fa_issued, auth.2fa_failed, auth.2fa_locked, auth.2fa_verified) + their severities.
- `src/app/api/admin/profile/route.ts` + `audit-events/[id]/route.ts` — confirmed Next.js 16 `params: Promise<{ id: string }>` + `await params` pattern for dynamic routes.
- `src/components/gateway/views/payment-intents-view.tsx` — confirmed existing Recharts usage pattern (BarChart + Bar + CartesianGrid + Tooltip + XAxis + YAxis + ResponsiveContainer) + the dark-theme contentStyle for the Tooltip (`backgroundColor: "#1A1A1A"`, `border: "1px solid #222222"`, monospace font).

## Confirmation of constraints met
- Did NOT touch any files other than the 5 listed in the task brief (4 new API route files + 1 modified view).
- Did NOT add a new page route (only `/` is visible).
- Did NOT modify the Prisma schema.
- Did NOT introduce indigo/blue colors beyond the existing `--info` token already in the palette (and only on the pre-existing Session SecurityCard + a single "X active" badge in the new ActiveSessionsCard, kept consistent with the established `border-info/30 text-info` pattern).
- Did NOT add any new npm packages — used only recharts (already installed), shadcn/ui, framer-motion, lucide-react, sonner.
- Did NOT remove any existing functionality from settings-view.tsx (Profile, Telegram 2FA, Change Password, Security Overview, self-unlock all preserved verbatim).
- TypeScript strict — no `any` anywhere in the new/modified code. `where` object in DELETE-collection uses spread (`...(currentSessionId ? { NOT: { id: currentSessionId } } : {})`) to keep the type literal-clean. All `catch` blocks use `err instanceof Error ? err.message : "fallback"` narrowing.
- No `console.log` in any of the new files.
- All 4 new API routes call `requireAdmin()` and return 401 if not authenticated. Verified via curl: `GET /api/admin/sessions → 401`, `GET /api/admin/2fa/stats → 401`, `GET /api/admin/login-history?days=14 → 401` (and the [id] route is gated by the same `requireAdmin()` call).
- All 4 new API routes wrap their body in try/catch and return JSON `{ error }` with status 500 on unexpected failure.
- Lint: `bun run lint` → 0 errors, 0 warnings.

## Output files

### 1. `src/app/api/admin/sessions/route.ts` (NEW, ~140 lines)
- **GET handler**: `requireAdmin()` → derives "current" session by looking up the most-recently-consumed TwoFaSession for the admin (best-effort, since `gw_auth` doesn't carry a session id). Fetches all unconsumed + unexpired TwoFaSession rows, returns `{ sessions, currentSessionId }` with each row carrying `id, ipAddress, userAgent, createdAt, expiresAt, attemptCount, isCurrent`.
- **DELETE handler**: derives current session, then `deleteMany` on `{ adminId, isConsumed: false, expiresAt: { gt: now }, NOT: { id: currentSessionId } }`. Records `admin.sessions_revoked_all` audit event with `revokedCount` + `currentSessionId` in detail. Returns `{ status, revokedCount }`.

### 2. `src/app/api/admin/sessions/[id]/route.ts` (NEW, ~75 lines)
- **DELETE handler**: `requireAdmin()` → `await params` for `id`. 404 if session not found OR `adminId !== admin.id` (defense-in-depth). Deletes the session, records `admin.session_revoked` audit event with the session's IP, UA, wasConsumed, wasExpired context in the detail. Returns `{ status: "success" }` on 200.

### 3. `src/app/api/admin/2fa/stats/route.ts` (NEW, ~65 lines)
- **GET handler**: 4 parallel `db.twoFaSession.count()` queries (total / consumed / expired / last-7-days). Computes `healthPct = round(consumed / (consumed + expired) * 100)` (defaults to 100 when denom is 0). Returns `{ totalIssued, totalConsumed, totalExpired, last7Days, healthPct }`.

### 4. `src/app/api/admin/login-history/route.ts` (NEW, ~95 lines)
- **GET handler** with `?days=14` (default 14, clamped 1..90). Defines `SUCCESS_ACTIONS = { "auth.2fa_verified" }` and `FAILURE_ACTIONS = { "login.failed", "login.locked", "login.account_locked", "auth.2fa_failed", "auth.2fa_locked" }`. Other auth actions (e.g. `login.2fa_issued`) are excluded from both buckets to avoid double counting.
- Fetches all auth events with `createdAt >= from` (aligned to local midnight), buckets per local-day in JS (one entry per day in the range, oldest first, 0s for empty days) so the chart always has `days` data points. Returns `{ days, rows: [{ date, success, failure }], totals }`.

### 5. `src/components/gateway/views/settings-view.tsx` (MODIFIED, 501 → ~830 lines)
- Added imports: `useCallback, useMemo` from react; `AnimatePresence` from framer-motion; Lucide icons `Activity, Clock, Globe, Monitor, ShieldAlert, ShieldCheck, Smartphone, Trash2, X`; Recharts `Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis`; shadcn `Tooltip, TooltipContent, TooltipTrigger`; `formatCountdown` from `@/lib/format`.
- **New component state**: `sessions, sessionsLoading, revokingId, revokingAll, twoFaStats, loginHistory, loginHistoryLoading, now` (ticks every 1s for live session countdowns).
- **New `useEffect`s**: 1s `setInterval` updating `now`; on mount, fire `loadSessions + load2faStats + loadLoginHistory` in parallel (all `cache: "no-store"`).
- **New handlers**: `revokeSession(id)`, `revokeAllSessions()`.
- **New `useMemo`s**: `pwScore` (0..4 — length≥8, uppercase, digit, special, +1 each), `pwChecks` ({ length, upper, lower, digit, special }), `securityScore` (composite 0..100 from 5 checks: passwordSet=20, telegram2fa=30, noLeakedSessions=20, failedLoginsOk=15, notLocked=15).
- **5 new sub-components** (all in same file):
  1. `SecurityScoreCard` — at the TOP of the Security Center. Conic-gradient circular ring with score 0..100 in big tabular-nums + bucket label ("Excellent" ≥85 green / "Good" ≥65 yellow / "Needs attention" ≥40 Nagad-orange / "At risk" <40 red). 5-row breakdown list with Check/X icons + `+points` per check.
  2. `PasswordStrengthMeter` — 4-segment bar + label "Weak/Fair/Good/Strong". Visible only when `newPw.length > 0`.
  3. `PasswordRequirements` — bordered card with 4 requirements (≥8 chars, mix of upper/lower, ≥1 digit, ≥1 special), each with green Check when met or muted X when not. 2-col grid on `sm:`.
  4. `TwoFaStatsCard` — 4 mini-stat boxes (Total issued / Verified / Expired / Last 7 days) with icons. Health % in top-right with tone color.
  5. `ActiveSessionsCard` — list of unconsumed 2FA sessions. Each row: device-icon (guessed from UA), IP, "This session" badge if current, failed-attempt badge if `attemptCount > 0`, truncated UA (full in `title`), created time (`timeAgo`), created datetime (`formatDateTime`), expires-in countdown (`formatCountdown` mm:ss, turns `text-error` when < 60s — driven by 1s `now` tick), per-row Revoke button (disabled when `isCurrent`, with Tooltip explaining why). Staggered Framer Motion entrance (0.03s delay per row). Empty state: "No active sessions besides this one." Footer: "Revoke all other sessions" button (disabled when `otherCount === 0`).
  6. `LoginHistoryChart` — Recharts `BarChart` (height 120px), stacked: success bar (green #22C55E) + failure bar (red #EF4444) on `stackId="a"`. Header with title "Login activity (last 14 days)" + legend showing totals. Cursor Tooltip styled in the existing Obsidian Terminal palette.
- **Layout**: header → `SecurityScoreCard` (top) → Profile → Telegram 2FA → Change Password (enhanced) → `TwoFaStatsCard` → `ActiveSessionsCard` → `LoginHistoryChart` → existing Security Overview. Consistent `space-y-6` spacing + `rounded-lg border border-border bg-card p-6 shadow-inner-glow` card styling.
- **No existing functionality removed**. The Change Password card's existing `Minimum 10 characters.` warning is preserved; the strength meter + requirements are added below the input grid (visible only when the user has typed something).

## Verification
- `bun run lint` → 0 errors, 0 warnings (verified twice).
- Dev server HMR-compiled all 4 new API routes on first hit:
  - `GET /api/admin/sessions 401 in 287ms (compile: 281ms, render: 6ms)`
  - `GET /api/admin/2fa/stats 401 in 172ms (compile: 166ms, render: 6ms)`
  - `GET /api/admin/login-history?days=14 401 in 182ms (compile: 177ms, render: 6ms)`
  - The 401s are correct (curl without a session cookie) and confirm `requireAdmin()` is properly gating every new endpoint.
- No compile errors in `dev.log`.

## Known issues / risks
- The "current session" derivation in `/api/admin/sessions` is best-effort: it uses the most-recently-consumed TwoFaSession as a proxy because `gw_auth` doesn't carry a 2FA session id. In the single-admin sandbox scenario this is fine. Worst case: a user revokes their own current session — harmless because `gw_auth` is independent of TwoFaSession records.
- The login-history `SUCCESS_ACTIONS` set only includes `auth.2fa_verified`. If future code adds another success action (e.g. SSO `login.success`), the set will need updating (one-line fix — module-level `const`).
- The `LoginHistoryChart` uses `interval="preserveStartEnd"` on the XAxis so labels don't overlap on narrow viewports; on very narrow mobile widths the labels may still be tight. The chart is in a `h-[120px]` container so the bars stay legible.
- I did NOT run `bun run build` (per the project rules — only `bun run lint` is used for verification).
