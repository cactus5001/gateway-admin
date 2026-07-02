import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/analytics/fraud?range=7d|30d|90d
 *
 * Fraud + risk analytics for the Insights view.
 *
 * Returns:
 *  - duplicateAttempts:         { transactionId, attemptCount, lastAttemptAt }[]
 *    transactions that triggered a DUPLICATE_TRANSACTION rejection (safeguard
 *    working as expected — list should typically be empty).
 *  - amountAnomalies:           { transactionId, amount, zScore, reason }[]
 *    transactions whose grossAmount sits >3 standard deviations from the mean.
 *  - velocityBySender:          { senderNumber, txnCount, timeSpanMinutes,
 *                                  velocityPerHour }[]
 *    senders with >5 transactions in any <60-minute window.
 *  - failedVerificationReasons: { reason, count, pct }[]
 *  - riskScore:                 { score: 0-100, factors: RiskFactor[] }
 *    100 = safe, 0 = high risk.
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireAdmin();
  if (response) return response;
  void admin;

  const url = new URL(req.url);
  const range = url.searchParams.get("range") || "7d";

  const rangeMs =
    range === "90d"
      ? 90 * 24 * 60 * 60 * 1000
      : range === "30d"
        ? 30 * 24 * 60 * 60 * 1000
        : 7 * 24 * 60 * 60 * 1000;

  const now = new Date();
  const rangeStart = new Date(now.getTime() - rangeMs);

  // Pull all transactions in the range
  const txns = await db.transaction.findMany({
    where: { createdAt: { gte: rangeStart } },
    select: {
      id: true,
      transactionId: true,
      senderNumber: true,
      grossAmount: true,
      netAmount: true,
      status: true,
      createdAt: true,
      merchantApiKeyId: true,
      webhookDelivered: true,
      webhookAttempts: true,
    },
    orderBy: { createdAt: "asc" },
  });

  /* ---------- duplicateAttempts ----------
   * Audit events with action "payment_intent.verification_failed" and detail
   * .reason === "DUPLICATE_TRANSACTION" — grouped by detail.transactionId.
   */
  const dupEvents = await db.auditEvent.findMany({
    where: {
      action: "payment_intent.verification_failed",
      createdAt: { gte: rangeStart },
    },
    select: { detail: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 500, // safety cap
  });
  const dupMap = new Map<
    string,
    { attemptCount: number; lastAttemptAt: Date }
  >();
  for (const ev of dupEvents) {
    if (!ev.detail) continue;
    let detail: { reason?: string; transactionId?: string } = {};
    try {
      detail = JSON.parse(ev.detail);
    } catch {
      continue;
    }
    if (detail.reason !== "DUPLICATE_TRANSACTION") continue;
    const tid = detail.transactionId;
    if (!tid) continue;
    const e = dupMap.get(tid) ?? { attemptCount: 0, lastAttemptAt: new Date(0) };
    e.attemptCount += 1;
    if (ev.createdAt > e.lastAttemptAt) e.lastAttemptAt = ev.createdAt;
    dupMap.set(tid, e);
  }
  const duplicateAttempts = Array.from(dupMap.entries())
    .map(([transactionId, e]) => ({
      transactionId,
      attemptCount: e.attemptCount,
      lastAttemptAt: e.lastAttemptAt.toISOString(),
    }))
    .sort((a, b) => b.attemptCount - a.attemptCount);

  /* ---------- amountAnomalies ----------
   * Transactions whose grossAmount is >3 standard deviations from the mean.
   * Uses the population standard deviation over all transactions in the range.
   */
  let mean = 0;
  let stdDev = 0;
  if (txns.length > 0) {
    const sum = txns.reduce((s, t) => s + t.grossAmount, 0);
    mean = sum / txns.length;
    const variance =
      txns.reduce((s, t) => s + Math.pow(t.grossAmount - mean, 2), 0) /
      txns.length;
    stdDev = Math.sqrt(variance);
  }
  const amountAnomalies =
    stdDev > 0
      ? txns
          .map((t) => ({
            transactionId: t.transactionId,
            amount: Math.round(t.grossAmount * 100) / 100,
            zScore: Math.round(((t.grossAmount - mean) / stdDev) * 100) / 100,
            reason: `Amount ${(t.grossAmount).toFixed(2)} BDT is >3σ from mean (μ=${mean.toFixed(2)}, σ=${stdDev.toFixed(2)})`,
          }))
          .filter((a) => a.zScore > 3)
          .sort((a, b) => b.zScore - a.zScore)
          .slice(0, 50)
      : [];

  /* ---------- velocityBySender ----------
   * Senders with >5 transactions in any 60-minute sliding window.
   * Approach: sort each sender's transactions by createdAt, then walk a
   * sliding window looking for any 5-tx span that completes in <60 min.
   */
  const bySender = new Map<string, Date[]>();
  for (const t of txns) {
    const arr = bySender.get(t.senderNumber) ?? [];
    arr.push(t.createdAt);
    bySender.set(t.senderNumber, arr);
  }

  const velocityBySender: Array<{
    senderNumber: string;
    txnCount: number;
    timeSpanMinutes: number;
    velocityPerHour: number;
  }> = [];

  const WINDOW_MIN = 60;
  const THRESHOLD = 5;
  for (const [senderNumber, dates] of bySender.entries()) {
    if (dates.length < THRESHOLD) continue;
    // dates already sorted ascending because txns were ordered ascending
    // Find the densest 5-tx window.
    let bestWindow: { span: number; count: number } | null = null;
    for (let i = 0; i + THRESHOLD - 1 < dates.length; i++) {
      const start = dates[i].getTime();
      const end = dates[i + THRESHOLD - 1].getTime();
      const spanMin = (end - start) / 60000;
      if (spanMin <= WINDOW_MIN) {
        if (!bestWindow || spanMin < bestWindow.span) {
          bestWindow = { span: spanMin, count: THRESHOLD };
        }
      }
    }
    if (bestWindow) {
      // Use the densest 5-tx window for the velocity calculation
      const spanH = bestWindow.span / 60;
      const velocity = spanH > 0 ? bestWindow.count / spanH : bestWindow.count * 60;
      velocityBySender.push({
        senderNumber,
        txnCount: dates.length,
        timeSpanMinutes: Math.round(bestWindow.span * 100) / 100,
        velocityPerHour: Math.round(velocity * 100) / 100,
      });
    }
  }
  velocityBySender.sort((a, b) => b.velocityPerHour - a.velocityPerHour);

  /* ---------- failedVerificationReasons ---------- */
  const reasonCount = new Map<string, number>();
  let totalFailures = 0;
  for (const ev of dupEvents) {
    if (!ev.detail) continue;
    let detail: { reason?: string } = {};
    try {
      detail = JSON.parse(ev.detail);
    } catch {
      continue;
    }
    const reason = detail.reason || "UNKNOWN";
    reasonCount.set(reason, (reasonCount.get(reason) ?? 0) + 1);
    totalFailures += 1;
  }
  const failedVerificationReasons = Array.from(reasonCount.entries())
    .map(([reason, count]) => ({
      reason,
      count,
      pct:
        totalFailures > 0
          ? Math.round((count / totalFailures) * 10000) / 100
          : 0,
    }))
    .sort((a, b) => b.count - a.count);

  /* ---------- riskScore ----------
   * Compose a 0-100 score (100 = safe, 0 = high risk) from five factors.
   * Each factor contributes to either raising or lowering the score.
   */
  const totalTxns = txns.length;
  const verifiedTxns = txns.filter((t) => t.status === "VERIFIED").length;
  const failedTxns = txns.filter(
    (t) => t.status === "FAILED" || t.status === "DISPUTED",
  ).length;
  const successRate =
    totalTxns > 0 ? (verifiedTxns / totalTxns) * 100 : 100;
  const failureRate =
    totalTxns > 0 ? (failedTxns / totalTxns) * 100 : 0;

  // Webhook delivery rate (verified txns that delivered webhook)
  const webhooksAttempted = txns.filter((t) => t.webhookAttempts > 0).length;
  const webhooksDelivered = txns.filter((t) => t.webhookDelivered).length;
  const webhookDeliveryRate =
    webhooksAttempted > 0 ? (webhooksDelivered / webhooksAttempted) * 100 : 100;

  const anomalyCount = amountAnomalies.length;
  const velocityCount = velocityBySender.length;
  const dupCount = duplicateAttempts.length;

  // Build the 5 factors.
  const factors: Array<{
    name: string;
    impact: number; // positive = good, negative = bad
    detail: string;
  }> = [];

  // Factor 1 — Transaction success rate
  const successImpact = Math.round((successRate - 80) * 0.3); // ±6 pts max
  factors.push({
    name: "Transaction success rate",
    impact: successImpact,
    detail: `${successRate.toFixed(1)}% of ${totalTxns} transactions verified successfully (baseline: 80%).`,
  });

  // Factor 2 — Webhook delivery reliability
  const webhookImpact = Math.round((webhookDeliveryRate - 90) * 0.2); // ±2 pts max
  factors.push({
    name: "Webhook delivery reliability",
    impact: webhookImpact,
    detail: `${webhookDeliveryRate.toFixed(1)}% of ${webhooksAttempted} webhook attempts delivered (baseline: 90%).`,
  });

  // Factor 3 — Amount anomalies (statistical outliers)
  const anomalyImpact = -Math.min(20, anomalyCount * 4);
  factors.push({
    name: "Amount anomalies (>3σ outliers)",
    impact: anomalyImpact,
    detail:
      anomalyCount === 0
        ? "No statistically anomalous transaction amounts detected."
        : `${anomalyCount} transaction${anomalyCount === 1 ? "" : "s"} flagged (>3σ from mean).`,
  });

  // Factor 4 — Sender velocity anomalies
  const velocityImpact = -Math.min(20, velocityCount * 4);
  factors.push({
    name: "Sender velocity anomalies",
    impact: velocityImpact,
    detail:
      velocityCount === 0
        ? "No senders exceeded 5 transactions in any 60-minute window."
        : `${velocityCount} sender${velocityCount === 1 ? "" : "s"} exceeded 5 txns in <60min.`,
  });

  // Factor 5 — Duplicate verification attempts
  const dupImpact = -Math.min(15, dupCount * 3);
  factors.push({
    name: "Duplicate verification attempts",
    impact: dupImpact,
    detail:
      dupCount === 0
        ? "Single-consume protection held — no duplicate attempts."
        : `${dupCount} duplicate attempt${dupCount === 1 ? "" : "s"} rejected by single-consume safeguard.`,
  });

  // Baseline 80 + sum of impacts, clamped to [0, 100].
  const rawScore = 80 + factors.reduce((s, f) => s + f.impact, 0);
  const score = Math.max(0, Math.min(100, rawScore));

  const riskScore = {
    score: Math.round(score),
    factors,
  };

  return NextResponse.json({
    range,
    duplicateAttempts,
    amountAnomalies,
    velocityBySender,
    failedVerificationReasons,
    riskScore,
  });
}
