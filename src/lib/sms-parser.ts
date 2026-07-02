/**
 * SMS / Notification parser engine for bKash and Nagad.
 * Implements the regex-based extraction specified in SECTION 5.2 of the spec.
 * Handles Bengali text in Nagad messages.
 */

export type Platform = "bKash" | "Nagad";
export type CaptureMethod = "SMS" | "NOTIFICATION";
export type TransactionType = "CASH_IN" | "PAYMENT" | "SEND_MONEY" | "CASH_OUT";

export interface ParsedTransaction {
  platform: Platform;
  transactionType: TransactionType;
  senderNumber: string;
  grossAmount: number;
  transactionId: string;
  rawSmsBody?: string;
  rawNotificationBody?: string;
  captureMethod: CaptureMethod;
  parsedAt: string;
  cashoutCharge: number;
}

export interface ParseError {
  reason: string;
  raw: string;
}

/** Validate a Bangladeshi mobile number: 01XXXXXXXXX (11 digits) */
export function isValidBangladeshiNumber(num: string): boolean {
  const cleaned = num.replace(/[\s\-+]/g, "");
  return /^01\d{9}$/.test(cleaned);
}

/** Transaction ID: alphanumeric, 8-20 characters */
export function isValidTransactionId(id: string): boolean {
  return /^[A-Za-z0-9]{8,20}$/.test(id);
}

/** Detect platform from sender address or body */
export function detectPlatform(sender: string, body: string): Platform | null {
  const s = (sender || "").toLowerCase();
  const b = (body || "").toLowerCase();
  if (s.includes("bkash") || b.includes("bkash")) return "bKash";
  if (s.includes("nagad") || b.includes("নগদ") || b.includes("nagad")) return "Nagad";
  return null;
}

/** Normalize a Bangladeshi number to 01XXXXXXXXX */
function normalizeNumber(raw: string): string {
  let n = raw.replace(/[\s\-+]/g, "");
  // Strip leading 880 country code
  if (n.startsWith("880")) n = "0" + n.slice(3);
  return n;
}

/** Extract the first numeric amount (handles commas) */
function extractAmount(text: string): number | null {
  // Match amounts like "Tk 1,234.56", "Tk.500", "1,234.56", "৳ 500"
  const patterns = [
    /tk\.?\s*([\d,]+\.?\d*)/i,
    /৳\s*([\d,]+\.?\d*)/,
    /([\d,]+\.\d{2})/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const num = parseFloat(m[1].replace(/,/g, ""));
      if (!isNaN(num) && num > 0) return num;
    }
  }
  return null;
}

/** Extract sender number — look for 01XXXXXXXXX */
function extractSender(text: string): string | null {
  const m = text.match(/01\d{9}/);
  if (m) return normalizeNumber(m[0]);
  return null;
}

/** Extract transaction ID — alphanumeric token near "TxnID", "TrxID", "Transaction ID" */
function extractTxnId(text: string): string | null {
  const patterns = [
    /(?:TxnID|TrxID|Txn ID|Transaction ID)[:\s#]*([A-Za-z0-9]{8,20})/i,
    /ID[:\s#]*([A-Za-z0-9]{8,20})/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && isValidTransactionId(m[1])) return m[1];
  }
  return null;
}

/** Compute cash-out charge per spec fee logic */
export function computeCashoutCharge(platform: Platform, grossAmount: number): number {
  if (platform === "bKash") {
    return Math.max(grossAmount * 0.0185, 2.0);
  }
  if (platform === "Nagad") {
    return Math.max(grossAmount * 0.0145, 2.0);
  }
  return 0;
}

/**
 * Parse a raw SMS / notification body.
 * Returns ParsedTransaction on success, or { reason } on failure.
 *
 * Implemented formats:
 *  - bKash "You have received Tk X,XXX.XX from 01XXXXXXXXX. TxnID XXXXXXXXXX"  → CASH_IN
 *  - bKash "Tk X,XXX.XX sent to ... from your bKash account"  → ignored (outgoing)
 *  - Nagad (Bengali) "আপনার নগদ একাউন্টে 01XXXXXXXXX থেকে Tk.X,XXX.XX জমা হয়েছে। Transaction ID: XXXXXXXXXX"
 *  - Nagad (English fallback) "Tk X,XXX.XX Cash In from 01XXXXXXXXX. TrxID XXXXXXXXXX"
 *  - bKash Payment "Payment of Tk X,XXX.XX received from 01XXXXXXXXX. TxnID XXXXXXXXXX" → PAYMENT
 */
export function parseSms(
  body: string,
  senderAddress = "",
  captureMethod: CaptureMethod = "SMS",
): ParsedTransaction | ParseError {
  const trimmed = (body || "").trim();
  if (!trimmed) return { reason: "EMPTY_BODY", raw: body };

  const platform = detectPlatform(senderAddress, trimmed);
  if (!platform) return { reason: "UNKNOWN_PLATFORM", raw: body };

  // Outgoing bKash send money — ignore
  if (/sent to\s+01\d{9}\s+from your bKash account/i.test(trimmed)) {
    return { reason: "OUTGOING_IGNORED", raw: body };
  }

  const amount = extractAmount(trimmed);
  if (amount === null) return { reason: "AMOUNT_NOT_FOUND", raw: body };

  const sender = extractSender(trimmed);
  if (!sender) return { reason: "SENDER_NOT_FOUND", raw: body };
  if (!isValidBangladeshiNumber(sender)) return { reason: "INVALID_SENDER_FORMAT", raw: body };

  const txnId = extractTxnId(trimmed);
  if (!txnId) return { reason: "TXN_ID_NOT_FOUND", raw: body };

  // Determine type
  let transactionType: TransactionType = "CASH_IN";
  if (/payment/i.test(trimmed) && !/cash\s*in/i.test(trimmed)) {
    transactionType = "PAYMENT";
  } else if (/cash\s*out/i.test(trimmed)) {
    transactionType = "CASH_OUT";
  } else if (/send\s*money/i.test(trimmed)) {
    transactionType = "SEND_MONEY";
  }

  return {
    platform,
    transactionType,
    senderNumber: sender,
    grossAmount: Math.round(amount * 100) / 100,
    transactionId: txnId,
    rawSmsBody: captureMethod === "SMS" ? body : undefined,
    rawNotificationBody: captureMethod === "NOTIFICATION" ? body : undefined,
    captureMethod,
    parsedAt: new Date().toISOString(),
    cashoutCharge: Math.round(computeCashoutCharge(platform, amount) * 100) / 100,
  };
}

/** Sample SMS bodies for the in-app "Test SMS Parser" tool */
export const SAMPLE_SMS_BODIES: { label: string; platform: Platform; body: string; sender: string }[] = [
  {
    label: "bKash — Cash In (received)",
    platform: "bKash",
    sender: "bKash",
    body: "You have received Tk 1,500.00 from 01711234567. TxnID 9K8M2N4P. Balance: Tk 12,450.00.",
  },
  {
    label: "bKash — Payment received",
    platform: "bKash",
    sender: "bKash",
    body: "Payment of Tk 500.00 received from 01998765432. TxnID 7Y6T5R3E. Ref: ORD-2026-001.",
  },
  {
    label: "Nagad — Cash In (Bengali)",
    platform: "Nagad",
    sender: "NAGAD",
    body: "আপনার নগদ একাউন্টে 01811234567 থেকে Tk.2,000.00 জমা হয়েছে। Transaction ID: NX4K9P2M7Q",
  },
  {
    label: "Nagad — Cash In (English)",
    platform: "Nagad",
    sender: "NAGAD",
    body: "Tk 750.00 Cash In from 01555123456 is successful. TrxID NG7P3K8M2L. Available Balance: 5,230.00.",
  },
  {
    label: "bKash — Outgoing (should be ignored)",
    platform: "bKash",
    sender: "bKash",
    body: "Tk 1,200.00 sent to 01711234567 from your bKash account. TxnID 3D4F5G6H.",
  },
  {
    label: "Invalid — bad transaction ID",
    platform: "bKash",
    sender: "bKash",
    body: "You have received Tk 300.00 from 01711234567. TxnID ABC.",
  },
];
