# Task 5-b: Insights & Analytics View

## Agent: full-stack-developer (Z.ai Code)

## Task Scope
Build a new "Insights & Analytics" view with deep analytics on transaction
patterns, device performance, merchant activity, and fraud indicators. Includes
4 API endpoints and a tabbed visualization view.

## Files Created

1. `src/app/api/analytics/transactions/route.ts` — `GET /api/analytics/transactions?range=24h|7d|30d|90d`
   - `hourlyDistribution`: 24-point array of {hour, count, volume}
   - `dailyTrend`: array of {date, count, volume, successRate} (pre-seeded continuous buckets)
   - `typeDistribution`: CASH_IN/PAYMENT/SEND_MONEY/CASH_OUT with count, volume, avgAmount
   - `statusFlow`: PENDING/VERIFIED/REFUNDED/DISPUTED/FAILED with count and pct
   - `amountDistribution`: 5 buckets (<100, 100-500, 500-1000, 1000-5000, 5000+)
   - `topSenders`: top 10 senders by volume
   - `avgProcessingTime`: average seconds from capture → verify (derived from
     `transaction.status_changed` audit events with detail.to="VERIFIED")
   - Uses `requireAdmin()`

2. `src/app/api/analytics/devices/route.ts` — `GET /api/analytics/devices?range=7d|30d|90d`
   - `performanceByDevice`: per-device txn count, volume, success rate, last active, avg heartbeat interval
   - `heartbeatReliability`: expectedBeats (= rangeSec / heartbeatIntervalSeconds),
     actualBeats (audit events with action containing "heartbeat", with
     heuristic fallback from lastHeartbeatAt), reliabilityPct
   - `captureMethodSplit`: {sms, notification} counts
   - `deviceActivityTimeline`: daily {activeCount, pairedCount} for the range
   - Uses `requireAdmin()`

3. `src/app/api/analytics/merchants/route.ts` — `GET /api/analytics/merchants?range=7d|30d|90d`
   - `topMerchants`: top 10 API keys by volume
   - `merchantGrowth`: daily {newKeys, activeKeys} timeline
   - `webhookPerformance`: {totalAttempts, successCount, failCount, avgResponseTime, successRate}
     from `webhook.*` audit events (parses detail.durationMs)
   - `endpointUsage`: v1 endpoint call counts + avg response time, mapped from
     audit-event actions via ACTION_TO_ENDPOINT lookup table
   - Uses `requireAdmin()`

4. `src/app/api/analytics/fraud/route.ts` — `GET /api/analytics/fraud?range=7d|30d|90d`
   - `duplicateAttempts`: payment_intent.verification_failed audit events with
     detail.reason="DUPLICATE_TRANSACTION", grouped by transactionId
   - `amountAnomalies`: transactions with z-score > 3 (population std dev)
   - `velocityBySender`: senders with >5 txns in any 60-min sliding window
   - `failedVerificationReasons`: grouped by detail.reason with pct
   - `riskScore`: composite 0-100 score (100 = safe) from 5 factors:
     success rate, webhook delivery reliability, amount anomalies,
     velocity anomalies, duplicate attempts. Each factor contributes an
     `impact` (positive = good, negative = bad).
   - Uses `requireAdmin()`

5. `src/components/gateway/views/insights-view.tsx` — Tabbed analytics view
   - Header with section-heading-accent + global range selector (24h/7d/30d/90d)
   - 4 Tabs: Transactions, Devices, Merchants, Fraud & Risk
   - 24h range coerces to "7d" for the Devices/Merchants/Fraud tabs (which only
     support 7d/30d/90d)
   - All charts use Recharts with dark theme (grid #222222, tooltip bg #1A1A1A,
     text #999999), ResponsiveContainer for responsiveness

   **Transactions Tab**:
   - Top stat strip (4 tiles): avg processing time, total txns, total volume, unique senders
   - Hourly distribution BarChart with peak-hour highlighting (bKash-pink gradient
     for peak hours, info-blue gradient for non-peak)
   - Daily trend ComposedChart (volume bars + success rate line, dual axis)
   - Type distribution horizontal bar visual (per-type color-coded progress bars)
   - Amount distribution BarChart (5 buckets)
   - Status flow funnel (5 stages with color-coded cards + → arrows)
   - Top senders table

   **Devices Tab**:
   - Top stat strip: paired devices, total txns, SMS captures, notification captures
   - Sortable device performance table (sort by txnCount/volume/successRate/reliability)
     with color-coded success rate + reliability (green ≥90%, amber ≥70%, red <70%)
   - Heartbeat reliability horizontal BarChart with green/amber/red bars
   - Capture method split donut chart (SMS info-blue, Notification Nagad-orange)
   - Device activity timeline AreaChart (active vs paired over time)

   **Merchants Tab**:
   - Webhook performance stat tiles (4): total attempts, success rate, fail count, avg response
   - Top merchants table (key label, txns, volume, success, last used)
   - Webhook performance donut (success vs fail) + breakdown cards
   - Endpoint usage horizontal BarChart (v1 endpoints)
   - Merchant growth LineChart (new keys + active keys)

   **Fraud & Risk Tab**:
   - Risk score RadialBarChart gauge (0-100, green/amber/red)
   - 5 contributing factors list with impact badges (+/- pts) + magnitude bars
   - Amount anomalies table (transactionId, amount, z-score) — empty state when clean
   - Velocity by sender table — empty state when clean
   - Failed verification reasons horizontal BarChart
   - Duplicate attempts table — empty state "No duplicate verification attempts
     detected — single-consume protection is active"

   All cards use `gradient-border-card`, `shadow-inner-glow`, Framer Motion
   staggered entrance (50ms delays), `row-hover-accent` on table rows,
   `text-mono` for numbers/IDs/timestamps, and `EmptyState` for sections with
   no data. Loading uses `CardSkeleton`.

## Files Modified

1. `src/lib/stores/app-store.ts` — Added `"insights"` to the `AppView` union
   type (positioned between `"overview"` and `"transactions"`).

2. `src/components/gateway/app-shell.tsx`:
   - Added `TrendingUp` to the lucide-react icon imports
   - Inserted `{ view: "insights", label: "Insights", icon: TrendingUp }`
     between Overview (key=1) and Transactions (key=2) in the NAV array
     (intentionally omitted `key` to preserve the existing 1-9 keyboard
     shortcut mapping)
   - Added `insights: "Insights & Analytics"` to VIEW_TITLES
   - Also added `reports: "Reports & Exports"` to VIEW_TITLES (required for
     the `Record<AppView, string>` type to compile, since the `reports` view
     was added to AppView by the parallel task 5-a)

3. `src/app/page.tsx`:
   - Imported `InsightsView` from `@/components/gateway/views/insights-view`
   - Added `{view === "insights" && <InsightsView />}` between Overview and Transactions

## QA / Verification
- `bun run lint` → 0 errors, 0 warnings
- All 4 analytics endpoints return 401 (unauthenticated) — confirms `requireAdmin()` is enforced
- Dev server compiles InsightsView and serves `/` with 200 OK
- Recharts dark theme styling matches the "Obsidian Terminal" palette
- All charts use ResponsiveContainer for responsiveness
- Color palette: bKash pink #E2136E, Nagad orange #F37021, info #3B82F6,
  success #22C55E, warning #F59E0B, error #EF4444
- All numbers/IDs/timestamps use `text-mono`
- Framer Motion staggered entrance (50ms delay per card) throughout
- All tables use `row-hover-accent` for hover feedback
- Empty states on every chart/table section when no data exists
