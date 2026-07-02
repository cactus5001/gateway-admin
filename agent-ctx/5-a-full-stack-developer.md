# Task 5-a — full-stack-developer (Z.ai Code)

## Task
Scheduled Reports Feature + Export Center — Prisma `Report` model, 5 API routes, `ReportsView` component, nav wiring, and "Schedule export" integration in Transactions / Audit Log / Webhooks views.

## Inputs read (from prior agents' work)
- `/home/z/my-project/worklog.md` — full project state, especially Task 1 (foundation), Task 8-API (audit-event instrumentation), Task 5-b (parallel Insights view — flagged that 5-a would also touch `app-store.ts`, `app-shell.tsx`, `page.tsx`).
- `prisma/schema.prisma` — original 7-model schema (AdminProfile, TwoFaSession, Device, MerchantApiKey, Transaction, ApkRelease, PaymentIntent, AuditEvent) to mirror field patterns.
- `src/app/api/transactions/export/route.ts` + `src/app/api/audit-events/export/route.ts` — CSV escape patterns + query param conventions to mirror in the new export endpoints.
- `src/lib/auth-guard.ts` — `requireAdmin()` returns `{admin, response}` shape; pass through `response` if set.
- `src/lib/audit-event.ts` — `recordAuditEvent({category, action, severity, message, actorId, targetType, targetId, detail, ipAddress, userAgent})` + `extractRequestMeta(req)`. Category union: `auth | admin | transaction | device | webhook | system | api_key | payment_intent` — used `"admin"` for all report.* actions since there's no `"report"` category.
- `src/lib/telegram.ts` — `sendTelegramMessage(botToken, chatId, text)` returns `{ok, note?}`. Gracefully degrades.
- `src/lib/format.ts` — `formatBDT`, `formatNumber`, `formatDateTime`, `timeAgo`, `formatBytes`. All used in the view.
- `src/components/gateway/views/audit-log-view.tsx` — StatCard + filter bar + shimmer row patterns to mirror in ReportsView.
- `src/components/gateway/views/api-keys-view.tsx` — AlertDialog confirmation flow + DropdownMenu actions pattern.
- `src/components/gateway/primitives.tsx` — `CardSkeleton`, `EmptyState` exports.
- `src/components/ui/table.tsx` — confirmed `<motion.tr>` is a valid child of `<TableBody>` (which is just `<tbody>`).
- `src/app/globals.css` — confirmed `gradient-border-card`, `section-heading-accent`, `chip-lift`, `frosted-panel`, `row-hover-accent`, `shadow-inner-glow`, `text-mono`, `animate-shimmer`, `premium-table-row` utility classes exist.

## Confirmation of constraints met
- All API routes use `requireAdmin()` and pass through `response` if set.
- All API routes record audit events for create / generate / delete / telegram send / telegram fail / generate success / generate fail.
- No new page route — only the view component, API routes, and store/nav wiring.
- All numbers / IDs / sizes / timestamps use `text-mono`.
- Used the existing color tokens (`info`, `success`, `warning`, `error`, `bkash`, `nagad`) — NO new colors introduced.
- `motion.tr` for staggered row entrance (delay = `min(i * 0.05, 0.4)`, matching the spec's 50ms stagger).
- `shadow-inner-glow` on all cards.
- `gradient-border-card` on the reports table + scheduled-reports panel.
- `row-hover-accent` on each table row + each scheduled tile.
- `section-heading-accent` on the page header.
- `frosted-panel` not directly used (it's on the topbar — same as other views).
- `chip-lift` not directly used (it's on the LivePill — same as other views).
- All 4 StatCards use the same `rounded-lg border border-border bg-card p-4 shadow-inner-glow` pattern as audit-log-view's StatCard.
- `bun run lint` → 0 errors, 0 warnings.

## Output files (created / modified)

### Created
1. `src/lib/report-generator.ts` (650 lines) — shared engine: `generateReport`, `buildTelegramSummary`, `nextScheduledFor`, internal `buildSummary` / `buildTransactionExport` / `buildAuditExport` / CSV/JSON renderers.
2. `src/app/api/reports/route.ts` (217 lines) — GET (list) + POST (create with synchronous gen for "once").
3. `src/app/api/reports/[id]/route.ts` (101 lines) — GET + DELETE.
4. `src/app/api/reports/[id]/download/route.ts` (90 lines) — file streaming with Content-Type / Content-Disposition, 409 if not READY, 410 if expired.
5. `src/app/api/reports/[id]/send-telegram/route.ts` (95 lines) — Telegram delivery + audit recording.
6. `src/app/api/reports/generate/route.ts` (112 lines) — manual regen endpoint, advances `scheduledFor` for recurring reports.
7. `src/components/gateway/views/reports-view.tsx` (1390 lines) — full Reports & Exports UI.

### Modified
1. `prisma/schema.prisma` — added `Report` model (15 fields + 2 composite indexes).
2. `src/lib/stores/app-store.ts` — added `"reports"` to `AppView` union.
3. `src/components/gateway/app-shell.tsx` — added `FileText` import + `reports` NAV entry + `reports: "Reports & Exports"` in `VIEW_TITLES`.
4. `src/app/page.tsx` — imported `ReportsView`, added `{view === "reports" && <ReportsView />}`.
5. `src/components/gateway/command-palette.tsx` — added `FileText` import + "Reports & Exports" nav item.
6. `src/components/gateway/views/transactions-view.tsx` — added `CalendarClock` import, `setView` selector, "Schedule export" button next to "Export".
7. `src/components/gateway/views/audit-log-view.tsx` — added `CalendarClock` import, `useAppStore` + `setView`, "Schedule export" button next to "Export CSV".
8. `src/components/gateway/views/webhooks-view.tsx` — added `CalendarClock` import, `useAppStore` + `setView`, "Export deliveries" button before "Refresh".

## Verification
- `cd /home/z/my-project && bun run lint` → exit 0, **0 errors, 0 warnings**.
- `bun run db:push` → "🚀 Your database is now in sync with your Prisma schema. Done in 31ms" + Prisma Client regenerated.
- Curl-tested all 5 new endpoints against the dev server: all return 401 (unauthenticated) — confirms `requireAdmin()` is enforced on every route.
- Caught and fixed one compile error: `const rangeEnd = now; if (filters.to) rangeEnd = new Date(filters.to);` — `rangeEnd` was `const`, changed to `let`. Dev server surfaced it as `EcmascriptFile had an error: cannot reassign to a variable declared with const`. After fix, all routes compiled and returned 401 as expected.
- Dev server log shows 200s for existing routes and 401s for new routes — no compile errors after the fix.
- Did NOT run `bun run dev` or `bun run build` (dev server is already running).

## Coordination notes for the next agent
- The parallel task 5-b ("Insights" view) added its own NAV entry + VIEW_TITLES entry + page.tsx render line. Its rewrite of `app-shell.tsx` clobbered my initial NAV entry for `reports` (it kept the `VIEW_TITLES.reports` entry but dropped the NAV item + FileText import). I re-applied both — final state has both `insights` and `reports` in NAV with their respective icons (`TrendingUp` and `FileText`).
- The ReportsView exposes a `gw:open-report-dialog` custom event listener that accepts `{type: ReportType, format: ReportFormat, filters?: ReportFilters}` — the Transactions / Audit Log / Webhooks views fire this event after `setView("reports")` to pre-fill the New Report dialog. If any other view wants to surface a "Schedule export" button, dispatch the same event with the appropriate preset.
- Files are written to `/home/z/my-project/download/reports/<id>.<ext>` (relative to `process.cwd()`). The directory is auto-created with `fs.mkdir({ recursive: true })`.
- Files auto-expire after 7 days (`expiresAt = now + 7 * 24 * 60 * 60 * 1000`). The download route marks the row as `EXPIRED` and returns 410 if the expiry date has passed.
- Recurring reports are NOT auto-run by a cron — they only run when (a) the admin clicks Regenerate, or (b) a future scheduler picks up `scheduledFor <= now` rows. The current implementation only computes `scheduledFor` for display; a cron-style scheduler would need to be added as a separate mini-service if desired.
