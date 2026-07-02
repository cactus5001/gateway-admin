# Task 8-ACTIVITY-LOG — full-stack-developer

## Task
Build the Activity Log view component at `src/components/gateway/views/audit-log-view.tsx`.

## Inputs read (from prior agents' work)
- `/home/z/my-project/worklog.md` — full project state, especially Task 1 (foundation) and Task 8-API (audit-event instrumentation across 15 API routes).
- `src/app/api/audit-events/route.ts` — API contract: `GET /api/audit-events` returns `{ total, limit, offset, rows, aggregates: { byCategory, bySeverity } }` with `detail` pre-parsed via `safeParse`. Query params: category, severity, action, actorId, q, from, to, limit, offset.
- `src/components/gateway/views/payment-intents-view.tsx` — StatCard pattern, filter bar, inline shimmer rows, Apply button, auto-refresh setInterval.
- `src/components/gateway/primitives.tsx` — `CardSkeleton`, `EmptyState`, `PlatformPill` exports.
- `src/components/gateway/views/overview-view.tsx` — "Live data feed" pill pattern, MetricCard styling, shadow-inner-glow.
- `src/lib/format.ts` — `formatDateTime`, `timeAgo`, `formatNumber` helpers.
- `src/app/globals.css` — confirmed `--color-bkash`, `--color-nagad`, `--color-success`, `--color-warning`, `--color-error`, `--color-info` are all defined as `@theme inline` tokens, so `bg-bkash/10`, `text-bkash`, `border-info/30` etc. all work as Tailwind v4 utilities.

## Confirmation of constraints met
- View is already wired in `app-shell.tsx` (sidebar item line 53), `command-palette.tsx` (line 76), and `app-store.ts` `AppView` union (line 15). Did NOT modify these.
- Did NOT modify Prisma schema or any API routes.
- Did NOT add a new page route — only the view component.
- Did NOT use any indigo/blue colors beyond the existing `--info` (#3B82F6) already in the palette.
- Used all the imports from the spec (Button, Input, Select+sub-parts, Badge, CardSkeleton, EmptyState, formatDateTime, formatNumber, timeAgo, all 10 listed lucide icons + Loader2 for the refresh spinner state matching payment-intents-view).

## Output file
`src/components/gateway/views/audit-log-view.tsx` — 380 lines, single named export `AuditLogView`, `"use client"` directive.

### Structure
1. **Header** — h2 "Activity log" + subtitle, "Live data feed" green-pulsing pill, Refresh button (top-right) with RefreshCw icon that swaps to Loader2 spin while loading.
2. **Stat strip** — 4 StatCards in `grid-cols-2 lg:grid-cols-4`: Total events (info/History), Success (success/CheckCircle2), Warnings (warning/AlertTriangle), Errors (error/XCircle). Uses `aggregates.bySeverity` with safe fallbacks. On the very first load (before any data has arrived), renders 4 `<CardSkeleton />` placeholders.
3. **Filter bar** — `rounded-lg border border-border bg-card p-3 flex flex-wrap gap-2`: search Input (Search icon, min-w-200px, h-9, Enter-to-apply) + Category Select (ALL + 8 categories) + Severity Select (ALL + 4 severities) + Apply button.
4. **Timeline** — `<ol>` with absolutely-positioned vertical line at `left-[5px]`. Each `<motion.li>`: left = severity-colored dot (`size-2.5 rounded-full ring-2 ring-card`), middle = message + action code (mono uppercase) + category Badge + optional target chip ("→ transaction:abc123…"), right = `timeAgo` (mono, title tooltip = full `formatDateTime`), actor (User icon + actorId or "system"), optional IP (Globe icon). Expandable `detail` JSON in a `<pre>` block. Framer Motion staggered entrance with `delay: Math.min(i * 0.02, 0.3)`. Container `max-h-[calc(100vh-440px)] overflow-y-auto scrollbar-thin`. Cap enforced via `limit=100` query param + footer "Showing X of Y events".
5. **Loading state** — 8 shimmer skeleton rows in a timeline-shaped layout.
6. **Empty state** — `<EmptyState icon={History} title="No audit events yet" description="Events will appear here as admin and system actions occur." />`.

### Behavior
- `useCallback` for `load` with deps `[category, severity, q]`.
- `useEffect` calls `load()` on mount + `setInterval(load, 30_000)` with cleanup.
- `toast.error("Failed to load audit events.")` on fetch failure.
- Tracked `hasLoaded` state to distinguish initial-load skeleton (render CardSkeletons + shimmer timeline) from refresh-during-data state (keep showing existing rows, only the Refresh button spinner updates) — matches payment-intents-view behavior.
- Used exact `CATEGORY_STYLES` and `SEVERITY_DOT` maps from the spec verbatim, with safe fallbacks (`FALLBACK_CATEGORY = CATEGORY_STYLES.system`, `FALLBACK_SEVERITY_DOT = "bg-muted-foreground"`).

## Verification
- `cd /home/z/my-project && bun run lint` → exit 0, **0 errors, 0 warnings**.
- Dev server log: clean, no compile errors. (File isn't imported anywhere yet — parent agent will wire it into `src/app/page.tsx` via `{view === "audit-log" && <AuditLogView />}`.)

## For the next agent (parent orchestrator)
The view is ready to render. To make it visible, add this single line to `src/app/page.tsx` inside the `<AppShell>` block (e.g., after the `payment-intents` line):
```tsx
{view === "audit-log" && <AuditLogView />}
```
with the corresponding import:
```tsx
import { AuditLogView } from "@/components/gateway/views/audit-log-view";
```
The sidebar entry, command palette entry, and `AppView` type are already in place.
