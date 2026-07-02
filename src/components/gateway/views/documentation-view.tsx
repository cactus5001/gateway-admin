"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BookOpen,
  Check,
  Copy,
  Globe,
  KeyRound,
  Link,
  Lock,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";

function CodeBlock({
  code,
  language = "bash",
}: {
  code: string;
  language?: string;
}) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-md border border-border bg-secondary/40 p-3 text-mono text-xs leading-relaxed text-foreground scrollbar-thin">
        <code dangerouslySetInnerHTML={{ __html: highlightCode(code, language) }} />
      </pre>
      <button
        onClick={() => {
          navigator.clipboard
            .writeText(code)
            .then(() => toast.success("Copied to clipboard."))
            .catch(() => toast.error("Copy failed."));
        }}
        aria-label="Copy code"
        className="absolute right-2 top-2 rounded border border-border bg-background/80 p-1 text-muted-foreground hover:text-foreground"
      >
        <Copy className="size-3" />
      </button>
      {language && (
        <span className="absolute right-2 bottom-2 text-[9px] uppercase tracking-wider text-muted-foreground/50">
          {language}
        </span>
      )}
    </div>
  );
}

/** Very lightweight syntax highlighting — wraps keywords, strings, numbers in spans. */
function highlightCode(code: string, language: string): string {
  if (language === "bash") {
    return code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      // Comments
      .replace(/(#.*$)/gm, '<span class="syntax-comment">$1</span>')
      // Strings
      .replace(/(&quot;|")(.*?)(\1)/g, '<span class="syntax-string">"$2"</span>')
      // Numbers
      .replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>')
      // Flags / keywords
      .replace(/\b(curl|POST|GET|PUT|DELETE|PATCH|HEAD|OPTIONS|-X|-H|-d|echo|export|import|from|const|let|var|function|return|if|else|await|async|new|try|catch|throw)\b/g, '<span class="syntax-keyword">$1</span>');
  }
  if (language === "json") {
    return code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      // Keys
      .replace(/(&quot;|")(.*?)(&quot;|")\s*:/g, '<span class="syntax-keyword">"$2"</span>:')
      // String values
      .replace(/:\s*(&quot;|")(.*?)(&quot;|")/g, ': <span class="syntax-string">"$2"</span>')
      // Numbers
      .replace(/:\s*(\d+\.?\d*)/g, ': <span class="syntax-number">$1</span>')
      // Booleans
      .replace(/:\s*(true|false|null)/g, ': <span class="syntax-keyword">$1</span>');
  }
  if (language === "javascript" || language === "typescript") {
    return code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      // Comments
      .replace(/(\/\/.*$)/gm, '<span class="syntax-comment">$1</span>')
      // Strings
      .replace(/(&quot;|")(.*?)(\1)/g, '<span class="syntax-string">"$2"</span>')
      // Template strings
      .replace(/(`[^`]*`)/g, '<span class="syntax-string">$1</span>')
      // Numbers
      .replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>')
      // Keywords
      .replace(/\b(import|from|export|const|let|var|function|return|if|else|await|async|new|try|catch|throw|class|extends|typeof|instanceof)\b/g, '<span class="syntax-keyword">$1</span>');
  }
  if (language === "markdown") {
    return code
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      // URLs
      .replace(/(https?:\/\/[^\s]+)/g, '<span class="syntax-string">$1</span>')
      // Numbers
      .replace(/\b(\d+\.?\d*)\b/g, '<span class="syntax-number">$1</span>')
      // Headers
      .replace(/^(#{1,6}\s.+)$/gm, '<span class="syntax-keyword">$1</span>');
  }
  // Fallback — just escape HTML
  return code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function FieldRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-border py-2 text-xs last:border-0">
      <code className="text-mono text-info">{k}</code>
      <span className="col-span-2 text-mono text-muted-foreground">{v}</span>
    </div>
  );
}

const QUICK_LINKS = [
  { id: "create", label: "Create payment", icon: KeyRound },
  { id: "verify", label: "Verify payment", icon: ShieldCheck },
  { id: "webhook", label: "Webhooks", icon: Webhook },
  { id: "ai-prompt", label: "AI agent prompt", icon: BookOpen },
] as const;

export function DocumentationView() {
  const [showPrompt, setShowPrompt] = useState(false);

  const baseUrl = useMemo(() => {
    if (typeof window !== "undefined") return window.location.origin;
    return "https://gateway.example.com";
  }, []);

  const createExample = `curl -X POST ${baseUrl}/api/v1/payments/create \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer pgw_live_xxxxxxxxxxxxxxxxxxxxxxxx" \\
  -d '{
    "amount": 1500,
    "platform": "bKash",
    "merchantRef": "ORD-2026-001"
  }'`;

  const createResponse = `{
  "status": "success",
  "data": {
    "payment_intent_id": "pi_2k9f4h8j3m",
    "platform": "bKash",
    "gross_amount": 1500,
    "cashout_charge": 27.75,
    "net_amount": 1472.25,
    "expires_at": "2026-06-19T08:35:00.000Z",
    "instructions": "Send ৳1500.00 via bKash Send Money to 01XXXXXXXXX. Use your order reference \\"ORD-2026-001\\" as the note."
  }
}`;

  const verifyExample = `curl -X POST ${baseUrl}/api/v1/payments/verify \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer pgw_live_xxxxxxxxxxxxxxxxxxxxxxxx" \\
  -d '{
    "payment_intent_id": "pi_2k9f4h8j3m",
    "transaction_id": "9K8M2N4P",
    "sender_number": "01711234567"
  }'`;

  const verifySuccess = `{
  "verified": true,
  "net_amount": 1472.25,
  "captured_at": "2026-06-19T08:15:42.000Z",
  "transaction_id": "9K8M2N4P"
}`;

  const verifyFailure = `{
  "verified": false,
  "reason": "SENDER_MISMATCH"
}`;

  const webhookPayload = `{
  "event": "transaction.verified",
  "gateway_version": "1.0.0",
  "delivered_at": "2026-06-19T08:15:43.000Z",
  "data": {
    "transaction_id": "9K8M2N4P",
    "platform": "bKash",
    "type": "CASH_IN",
    "sender_number": "01711234567",
    "gross_amount": 1500,
    "cashout_charge": 27.75,
    "net_amount": 1472.25,
    "status": "VERIFIED",
    "captured_at": "2026-06-19T08:15:42.000Z",
    "payment_intent_id": "pi_2k9f4h8j3m"
  }
}`;

  const webhookVerifyNode = `import crypto from "crypto";

export async function POST(req) {
  const signature = req.headers.get("X-Gateway-Signature");
  const timestamp = req.headers.get("X-Gateway-Timestamp");
  const rawBody = await req.text();

  // Optional: reject replays older than 5 minutes
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    return new Response("Stale", { status: 401 });
  }

  const expected = crypto
    .createHmac("sha256", process.env.GATEWAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  if (!crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expected)
  )) {
    return new Response("Bad signature", { status: 401 });
  }

  const event = JSON.parse(rawBody);
  // Fulfill the customer's order here.
  console.log("Verified:", event.data.transaction_id);
  return new Response("OK", { status: 200 });
}`;

  const aiPrompt = `You are an AI agent integrated with the Gateway payment system.

BASE URL: ${baseUrl}

AUTHENTICATION:
  All requests require an Authorization: Bearer <pgw_live_...> header.
  Keys are issued in the LogicPay dashboard under "API Keys".

PAYMENT FLOW (run all 6 steps in order):
  1. Call POST /api/v1/payments/create with { amount, platform, merchantRef }.
     Receive payment_intent_id + instructions for the customer.
  2. Show the customer the instructions (which number to send to + reference).
  3. Wait for the customer to send money via bKash/Nagad.
  4. Ask the customer for the transaction_id (TrxID/TxnID) and their sender number.
  5. Call POST /api/v1/payments/verify with
     { payment_intent_id, transaction_id, sender_number }.
  6. If response.verified === true → fulfill the order.
     If response.verified === false → do NOT fulfill; check reason.

WEBHOOK HANDLING:
  If your merchant key has a webhook URL + secret configured, the gateway
  will POST a signed event to your server on every successful verification.
  Always verify the X-Gateway-Signature header before trusting the payload.

ERROR TABLE:
  TRANSACTION_NOT_FOUND  → ask customer to re-check the transaction ID
  SENDER_MISMATCH        → the sender number doesn't match the captured SMS
  DUPLICATE_TRANSACTION  → this transaction was already used to verify
  AMOUNT_INSUFFICIENT    → customer sent less than the required amount
  EXPIRED                → intent or transaction is past the 30-minute window
  NOT_YET_CAPTURED       → gateway device hasn't captured the SMS yet; retry shortly

DUPLICATE PROTECTION:
  - Each transaction_id can only verify ONE payment intent. Replay attempts
    return DUPLICATE_TRANSACTION (verified:false, HTTP 200).
  - Each payment_intent_id can only be VERIFIED once. Subsequent calls return
    DUPLICATE_TRANSACTION.

SECURITY REQUIREMENTS:
  - Treat any verified:false response as failure, even if HTTP status is 200.
  - The verify endpoint returns 200 with verified:false to prevent enumeration.
  - Never log full API keys. Mask to "pgw_live_...<last4>".
  - Reject any webhook whose X-Gateway-Signature does not match
    HMAC-SHA256(secret, rawBody) using a timing-safe comparison.
  - Reject any webhook whose X-Gateway-Timestamp is more than 5 minutes old.

REMINDER: A 200 from /verify does NOT mean the payment is good. Read
"verified": true before fulfilling the order.`;

  function scrollToSection(id: string) {
    // Trigger tab change via clicking the trigger
    const trigger = document.querySelector(`[data-state="inactive"][value="${id}"]`) as HTMLElement;
    if (trigger) trigger.click();
    // Scroll to the section after a short delay
    setTimeout(() => {
      const el = document.getElementById(`doc-section-${id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground section-heading-accent">Documentation</h2>
        <p className="text-sm text-muted-foreground">
          Public merchant API · webhook specification · AI agent prompt.
        </p>
      </div>

      {/* Quick links sidebar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3 shadow-inner-glow">
        <span className="mr-1 text-[10px] uppercase tracking-wider text-muted-foreground">Quick links</span>
        {QUICK_LINKS.map((link) => (
          <button
            key={link.id}
            onClick={() => scrollToSection(link.id)}
            className="chip-lift inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-info/40 hover:text-foreground"
          >
            <link.icon className="size-3" />
            {link.label}
          </button>
        ))}
      </div>

      {/* Base URL card */}
      <div className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-md bg-secondary p-2 text-muted-foreground">
              <Globe className="size-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Gateway Base URL
              </h3>
              <p className="text-xs text-muted-foreground">
                Auto-detected from your active deployment. No manual
                configuration required.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard
                .writeText(baseUrl)
                .then(() => toast.success("Base URL copied."))
                .catch(() => toast.error("Copy failed."));
            }}
          >
            <Copy className="size-3.5" />
            Copy
          </Button>
        </div>
        <div className="mt-3 rounded-md border border-border bg-secondary/40 px-3 py-2">
          <code className="text-mono text-sm text-foreground">{baseUrl}</code>
        </div>
      </div>

      <Tabs defaultValue="create" className="space-y-4">
        <TabsList>
          <TabsTrigger value="create">
            <KeyRound className="size-3.5" />
            Create payment
          </TabsTrigger>
          <TabsTrigger value="verify">
            <ShieldCheck className="size-3.5" />
            Verify payment
          </TabsTrigger>
          <TabsTrigger value="webhook">
            <Webhook className="size-3.5" />
            Webhooks
          </TabsTrigger>
          <TabsTrigger value="ai-prompt">
            <BookOpen className="size-3.5" />
            AI agent prompt
          </TabsTrigger>
        </TabsList>

        {/* Create */}
        <TabsContent value="create" className="space-y-4">
          <div id="doc-section-create" className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <div className="mb-3 flex items-center gap-2">
              <Badge className="rounded bg-success/10 text-success">POST</Badge>
              <code className="text-mono text-sm text-foreground">
                /api/v1/payments/create
              </code>
            </div>
            <p className="text-sm text-muted-foreground">
              Initiates a payment intent. Calculates the cash-out fee for the
              chosen platform and returns instructions for the customer.
            </p>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Authentication
              </h4>
              <FieldRow
                k="Authorization"
                v='Bearer <pgw_live_xxxxxxxx>  · merchant API key'
              />
              <FieldRow k="Content-Type" v="application/json" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Request body
              </h4>
              <FieldRow k="amount" v="number · positive, in BDT" />
              <FieldRow k="platform" v='string · "bKash" | "Nagad"' />
              <FieldRow k="merchantRef" v="string · optional · your order reference" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Fee calculation
              </h4>
              <div className="rounded-md border border-border bg-secondary/30 p-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-[color:var(--bkash)]" />
                  <span className="text-foreground">bKash</span>: 1.85% of gross,
                  minimum ৳2.00
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="size-2 rounded-full bg-[color:var(--nagad)]" />
                  <span className="text-foreground">Nagad</span>: 1.45% of gross,
                  minimum ৳2.00
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Example request
              </h4>
              <CodeBlock code={createExample} language="bash" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Response 200
              </h4>
              <CodeBlock code={createResponse} language="json" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Error responses
              </h4>
              <div className="space-y-1.5">
                {[
                  ["401", "Unauthorized · missing or invalid API key"],
                  ["422", "Validation failed · missing/invalid amount or platform"],
                  ["429", "Rate limit exceeded · too many requests per minute"],
                  ["500", "Internal error · retry with backoff"],
                ].map(([code, msg]) => (
                  <div
                    key={code}
                    className="flex items-center gap-3 rounded-md border border-border bg-secondary/30 px-3 py-2 text-xs"
                  >
                    <Badge
                      variant="outline"
                      className="rounded bg-error/10 text-error"
                    >
                      {code}
                    </Badge>
                    <span className="text-muted-foreground">{msg}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Verify */}
        <TabsContent value="verify" className="space-y-4">
          <div id="doc-section-verify" className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <div className="mb-3 flex items-center gap-2">
              <Badge className="rounded bg-success/10 text-success">POST</Badge>
              <code className="text-mono text-sm text-foreground">
                /api/v1/payments/verify
              </code>
            </div>
            <p className="text-sm text-muted-foreground">
              Cross-references the customer-submitted transaction against the
              gateway&apos;s captured SMS/notification records.
            </p>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Request body
              </h4>
              <FieldRow k="payment_intent_id" v="string · from /create" />
              <FieldRow k="transaction_id" v="string · TrxID/TxnID the customer received" />
              <FieldRow k="sender_number" v="string · 01XXXXXXXXX customer's number" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Verification logic — ALL must be true
              </h4>
              <ol className="space-y-1.5 text-xs text-muted-foreground">
                {[
                  "transaction_id EXISTS in transactions table",
                  "transaction_id is UNIQUE (DB enforces; double-verify = reject)",
                  "sender_number MATCHES captured sender_number",
                  "Transaction status IS 'VERIFIED' (captured by gateway device)",
                  "Amount >= payment_intent gross_amount",
                  "Transaction captured within last 30 minutes",
                ].map((item, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2"
                  >
                    <span className="text-mono text-info">{i + 1}.</span>
                    <span className="text-foreground">{item}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-warning">
                Important · enumeration-safe responses
              </h4>
              <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-muted-foreground">
                <Lock className="mb-1 size-3.5 text-warning" />
                Failures return <code className="text-mono text-foreground">HTTP 200</code>{" "}
                with <code className="text-mono text-foreground">verified: false</code>{" "}
                (not 4xx). This prevents enumeration of valid transaction IDs.
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Example request
              </h4>
              <CodeBlock code={verifyExample} language="bash" />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <h4 className="text-[10px] uppercase tracking-wider text-success">
                  Success response
                </h4>
                <CodeBlock code={verifySuccess} language="json" />
              </div>
              <div className="space-y-2">
                <h4 className="text-[10px] uppercase tracking-wider text-error">
                  Failure response
                </h4>
                <CodeBlock code={verifyFailure} language="json" />
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Reason codes
              </h4>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {[
                  ["TRANSACTION_NOT_FOUND", "Txn ID not in ledger"],
                  ["SENDER_MISMATCH", "Sender number doesn't match"],
                  ["DUPLICATE_TRANSACTION", "Txn already used to verify"],
                  ["AMOUNT_INSUFFICIENT", "Sent amount < required"],
                  ["EXPIRED", "Intent or capture past 30-min window"],
                  ["NOT_YET_CAPTURED", "Gateway device hasn't captured yet"],
                ].map(([code, msg]) => (
                  <div
                    key={code}
                    className="rounded-md border border-border bg-secondary/30 px-3 py-2 text-xs"
                  >
                    <code className="text-mono text-info">{code}</code>
                    <p className="mt-0.5 text-muted-foreground">{msg}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Webhook */}
        <TabsContent value="webhook" className="space-y-4">
          <div id="doc-section-webhook" className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <div className="mb-3 flex items-center gap-2">
              <Webhook className="size-4 text-success" />
              <h3 className="text-sm font-semibold text-foreground">
                Webhook event specification
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              When a transaction is verified, the gateway POSTs a signed event
              to your configured webhook URL.
            </p>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Payload
              </h4>
              <CodeBlock code={webhookPayload} language="json" />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Security headers
              </h4>
              <FieldRow
                k="X-Gateway-Signature"
                v="HMAC-SHA256(webhook_secret, raw_body) · hex"
              />
              <FieldRow
                k="X-Gateway-Timestamp"
                v="Unix seconds · reject if >5 min old"
              />
            </div>

            <div className="mt-5 space-y-2">
              <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Verification example · Node.js
              </h4>
              <CodeBlock code={webhookVerifyNode} language="javascript" />
            </div>
          </div>
        </TabsContent>

        {/* AI prompt */}
        <TabsContent value="ai-prompt" className="space-y-4">
          <div id="doc-section-ai-prompt" className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <BookOpen className="size-4 text-info" />
                <h3 className="text-sm font-semibold text-foreground">
                  AI Agent System Prompt
                </h3>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard
                    .writeText(aiPrompt)
                    .then(() => toast.success("Full prompt copied."))
                    .catch(() => toast.error("Copy failed."));
                }}
              >
                <Copy className="size-3.5" />
                Copy Full Prompt
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Paste this into your AI agent&apos;s system prompt to wire it into
              the gateway. Base URL is pre-filled with{" "}
              <code className="text-mono text-xs text-foreground">{baseUrl}</code>.
            </p>

            <Collapsible open={showPrompt} onOpenChange={setShowPrompt} className="mt-4">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <span>{showPrompt ? "Hide prompt" : "Show full prompt"}</span>
                  <Check className={`size-3.5 ${showPrompt ? "opacity-100" : "opacity-0"}`} />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3">
                <CodeBlock code={aiPrompt} language="markdown" />
              </CollapsibleContent>
            </Collapsible>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
