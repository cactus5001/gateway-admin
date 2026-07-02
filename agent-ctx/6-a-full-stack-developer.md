# Task 6-a — full-stack-developer (Z.ai Code)

## Task
Audit Log Advanced Features — actor/target filters + dedicated JSON Detail Inspector Sheet + per-event detail API.

## Inputs read (from prior agents' work)
- `/home/z/my-project/worklog.md` — full project state, especially Tasks 1 (foundation), 3 (frontend), 5 (E2E QA + fixes), 7 (webhook/intent detail sheets + bulk ops + global search + styling polish), and 8-ACTIVITY-LOG (audit-log-view creation).
- `/home/z/my-project/src/app/api/audit-events/route.ts` — existing list endpoint (category, severity, action, actorId, q, from, to filters; returns `{ rows, total, aggregates: { byCategory, bySeverity } }`).
- `/home/z/my-project/src/components/gateway/views/audit-log-view.tsx` — existing view (stat strip, filter bar w/ category+severity+search, timeline list w/ expandable inline JSON, Export CSV button).
- `/home/z/my-project/src/components/gateway/transaction-detail-sheet.tsx` — established Sheet drawer pattern (right-side slide-out, header with platform pill + actions, sections, footer).
- `/home/z/my-project/src/components/ui/sheet.tsx` — confirmed Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter exports.
- `/home/z/my-project/prisma/schema.prisma` — AuditEvent model fields (id, category, action, severity, message, detail (string JSON), ipAddress, userAgent, actorId, targetId, targetType, createdAt). Confirmed Transaction, Device, MerchantApiKey, PaymentIntent models for the related-entity lookup.
- `/home/z/my-project/src/lib/audit-event.ts` — `recordAuditEvent` helper that serializes `detail` via `JSON.stringify` and writes `targetType`/`targetId` from caller inputs.
- `/home/z/my-project/src/lib/auth-guard.ts` — `requireAdmin()` returns `{ admin, response }` pattern.
- `/home/z/my-project/src/lib/format.ts` — `formatDateTime`, `timeAgo`, `formatBDT` exports.
- `/home/z/my-project/src/lib/stores/app-store.ts` — `useAppStore`, `setView`, `AppView` union (includes "audit-log", "transactions", "devices", "api-keys", "payment-intents").
- Grepped `gw:open-(txn|device|intent|webhook)-detail` to confirm existing CustomEvent deep-link names (dispatched by `command-palette.tsx` + `app-shell.tsx`, listened to by the respective views).

## Confirmation of constraints met
- Did NOT touch any files other than the 4 listed in the task brief.
- Did NOT add a new page route.
- Did NOT modify Prisma schema.
- Did NOT use indigo/blue colors beyond the existing `--info` token already in the palette.
- Used existing utility classes (`gradient-border-card`, `row-hover-gradient`, `live-dot`, `shadow-inner-glow`, `scrollbar-thin`, `text-mono`).
- TypeScript strict — no `any` anywhere in the new/modified code. Used `unknown` + type narrowing (4 type guards for the related entity preview).
- All Lucide icons used; no missing imports.
- Framer Motion entrance animations on new sheet sections (delays < 0.2s).
- 30s auto-refresh preserved.
- Backward-compatible API change (additive `aggregates.byAction` + new optional `targetType` param).

## Output files

### 1. `src/app/api/audit-events/route.ts` (modified)
- Added `targetType` query param (mirrors `actorId` pattern).
- Added `aggregates.byAction` — top 8 actions by count via parallel `db.auditEvent.groupBy`.
- Updated JSDoc to document the new param + aggregate.

### 2. `src/app/api/audit-events/[id]/route.ts` (new)
- GET endpoint with `requireAdmin` guard, params-as-Promise pattern.
- 404 on not-found; `safeParse` for detail JSON.
- `resolveRelated(targetType, targetId)` does targeted `findUnique` lookups for transaction / device / payment_intent / api_key based on the spec's exact `select` clauses. Wrapped in try/catch so a missing related entity never breaks the response.

### 3. `src/components/gateway/audit-event-detail-sheet.tsx` (new, ~640 lines)
- Right-side slide-out Sheet (`sm:max-w-xl md:max-w-2xl`).
- Severity-colored header icon, message, event id (mono), category badge, action badge, Copy deep link (Link2).
- 4 sections: metadata grid, target card with related preview, JSON inspector (with collapsible nodes + syntax coloring + toolbar), raw payload fallback (when detail is null).
- JSON inspector uses a fully-controlled architecture: parent owns `collapsedPaths: Set<string>`, each `JsonNode` derives `collapsed` from the set. "Expand all" clears the set; "Collapse all" walks the tree once via `collectCollapsiblePaths`. No effects, no cascading renders (lint rule `react-hooks/set-state-in-effect` satisfied).
- Related-entity card uses `useAppStore.setView(...)` + dispatches `gw:open-{txn|device|intent}-detail` CustomEvents. For `api_key`, navigates to the api-keys view (no key-detail sheet exists yet).

### 4. `src/components/gateway/views/audit-log-view.tsx` (modified)
- Added `action` + `targetType` state + 2 new Select filters in the filter bar.
- Action select populated from `aggregates.byAction` (top 8, with per-item count badge).
- Target type select with fixed options `["ALL", "transaction", "device", "payment_intent", "api_key", "admin"]`.
- Added "Clear" button (X icon) + active-filter-count Badge ("N filters" with Filter icon).
- Wired both new filters into `load()` + `exportCsv()` fetch (and updated `useCallback` deps).
- Made each timeline row clickable (role=button, tabIndex=0, onClick + Enter/Space keyboard handler). Renamed "Show detail" → "Quick view". Added stopPropagation to the inline toggle + pre so they don't trigger the row click.
- Applied `gradient-border-card` to the timeline container.
- Rendered `<AuditEventDetailSheet>` at the bottom, controlled by `detailEventId` + `detailOpen` state.
- Preserved the existing 30s auto-refresh, `row-hover-gradient`, `live-dot` indicator.

## Verification
- `cd /home/z/my-project && bun run lint` → exit 0, **0 errors, 0 warnings**.
- Initial lint run flagged 2 `react-hooks/set-state-in-effect` errors in the JSON viewer (per-node effects syncing to a context tick counter). Refactored to a fully controlled approach with `collapsedPaths: Set<string>` lifted to the parent. Lint clean on re-run.
- Dev server: clean compile, `GET /api/audit-events?limit=20 200` (the new `byAction` GROUP BY action query is visible in the Prisma query log), `GET /` 200. No runtime errors.
- Did NOT run `bun run dev` or `bun run build` (dev server is already running).

## For the next agent (parent orchestrator / QA)
The 4 files are end-to-end ready. Recommend an agent-browser QA pass:
1. Navigate to Activity Log.
2. Click a timeline row → AuditEventDetailSheet should slide out from the right with severity icon, message, metadata grid, target card (if applicable), and JSON inspector.
3. Test the JSON inspector: collapse/expand individual nodes, "Expand all", "Collapse all", "Copy JSON".
4. If the event has a related entity (transaction/device/intent), click the target card → should navigate to the appropriate view AND open its detail sheet.
5. Test the "Copy deep link" button (Link2 icon) in the sheet header.
6. Back in the Activity Log filter bar, test the new Action filter (dynamic options) + Target type filter, the "Clear" button, and the active-filter-count badge.
7. Verify the inline "Quick view" toggle still works (renamed from "Show detail") and doesn't trigger the row click.
8. Verify the 30s auto-refresh still fires.
