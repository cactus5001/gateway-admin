"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  Send,
  Terminal,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { formatDateTime } from "@/lib/format";

/* ---------- Types ---------- */

type HttpMethod = "GET" | "POST" | "PATCH";

interface TestResponse {
  status: number;
  statusText: string;
  durationMs: number;
  body: unknown;
  headers: Record<string, string>;
}

interface ApiKeyTestConsoleProps {
  apiKeyId: string | null;
  keyLabel: string | null;
  keyMasked: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/* ---------- Endpoint presets ---------- */

const ENDPOINT_PRESETS: {
  value: string;
  method: HttpMethod;
  description: string;
}[] = [
  {
    value: "/api/v1/payments/create",
    method: "POST",
    description: "Create a payment intent + compute fees",
  },
  {
    value: "/api/v1/transactions",
    method: "GET",
    description: "List the 5 most recent transactions for this key",
  },
  {
    value: "/api/v1/payments/verify",
    method: "POST",
    description: "Verify a payment (limited in test mode)",
  },
];

function defaultBody(method: HttpMethod, path: string): string {
  if (method === "POST" && path === "/api/v1/payments/create") {
    return JSON.stringify(
      {
        merchantRef: `TEST-${Date.now()}`,
        platform: "bKash",
        amount: 100,
        webhookUrl: null,
      },
      null,
      2,
    );
  }
  if (method === "POST" && path === "/api/v1/payments/verify") {
    return JSON.stringify(
      {
        payment_intent_id: "<paste intent id>",
        transaction_id: "<paste transaction id>",
        sender_number: "01XXXXXXXXX",
      },
      null,
      2,
    );
  }
  return "";
}

/* ---------- Component ---------- */

export function ApiKeyTestConsole({
  apiKeyId,
  keyLabel,
  keyMasked,
  open,
  onOpenChange,
}: ApiKeyTestConsoleProps) {
  const [method, setMethod] = useState<HttpMethod>("POST");
  const [path, setPath] = useState("/api/v1/payments/create");
  const [body, setBody] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<TestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [headersOpen, setHeadersOpen] = useState(false);

  // Re-seed defaults whenever a new key is opened.
  useEffect(() => {
    if (open && apiKeyId) {
      setMethod("POST");
      setPath("/api/v1/payments/create");
      setBody(defaultBody("POST", "/api/v1/payments/create"));
      setResponse(null);
      setError(null);
      setHeadersOpen(false);
    }
  }, [open, apiKeyId]);

  // When the user picks an endpoint preset via the dropdown, sync method + body.
  const applyPreset = useCallback((value: string) => {
    const preset = ENDPOINT_PRESETS.find((p) => p.value === value);
    if (!preset) return;
    setPath(preset.value);
    setMethod(preset.method);
    setBody(defaultBody(preset.method, preset.value));
    setResponse(null);
    setError(null);
  }, []);

  // When the user manually changes method or path, refresh the default body
  // if the textarea is empty or still holds a previous default.
  const onMethodChange = useCallback((m: HttpMethod) => {
    setMethod(m);
    setBody((prev) =>
      prev && prev.trim() ? prev : defaultBody(m, path),
    );
    setResponse(null);
    setError(null);
  }, [path]);

  const onPathChange = useCallback((v: string) => {
    setPath(v);
    setResponse(null);
    setError(null);
  }, []);

  const send = useCallback(async () => {
    if (!apiKeyId) return;
    let parsedBody: unknown = null;
    if (body && body.trim()) {
      try {
        parsedBody = JSON.parse(body);
      } catch (e) {
        setError(
          e instanceof Error ? `Invalid JSON body: ${e.message}` : "Invalid JSON body.",
        );
        setResponse(null);
        return;
      }
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/keys/${apiKeyId}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method, path, body: parsedBody }),
      });
      const json = (await res.json()) as TestResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || `Request failed with status ${res.status}.`);
        setResponse(null);
        return;
      }
      setResponse(json);
      toast.success(
        `Response ${json.status} · ${json.durationMs}ms`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
      setResponse(null);
    } finally {
      setSending(false);
    }
  }, [apiKeyId, body, method, path]);

  const copyAsCurl = useCallback(() => {
    const url = `https://api.your-gateway.com${path}`;
    const parts: string[] = [
      "curl",
      "-X",
      method,
      `"${url}"`,
      "-H",
      '"Content-Type: application/json"',
      "-H",
      '"Authorization: Bearer YOUR_API_KEY"',
    ];
    if (body && body.trim()) {
      // Escape single quotes / inner double quotes minimally for shell.
      const compact = JSON.stringify(JSON.parse(body));
      parts.push("-d");
      parts.push(`'${compact}'`);
    }
    const cmd = parts.join(" \\\n  ");
    navigator.clipboard
      .writeText(cmd)
      .then(() => toast.success("cURL command copied."))
      .catch(() => toast.error("Copy failed."));
  }, [method, path, body]);

  const preset = ENDPOINT_PRESETS.find((p) => p.value === path);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Terminal className="size-4 text-info" />
            Live Test Console
          </DialogTitle>
          <DialogDescription>
            Exercise the merchant API on behalf of{" "}
            <span className="text-foreground">{keyLabel ?? "this key"}</span>{" "}
            <span className="text-mono text-muted-foreground">
              ({keyMasked ?? "—"})
            </span>
            . No raw key required — calls are authenticated via your admin
            session.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Endpoint presets */}
          <div className="space-y-2">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Endpoint preset
            </Label>
            <Select value={path} onValueChange={applyPreset}>
              <SelectTrigger className="w-full text-mono text-xs">
                <SelectValue placeholder="Pick an endpoint…" />
              </SelectTrigger>
              <SelectContent>
                {ENDPOINT_PRESETS.map((p) => (
                  <SelectItem key={p.value} value={p.value} className="text-mono text-xs">
                    <span className="flex w-full items-center gap-2">
                      <Badge
                        variant="outline"
                        className="rounded border-border bg-secondary text-[9px] uppercase text-muted-foreground"
                      >
                        {p.method}
                      </Badge>
                      <span className="truncate">{p.value}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {preset && (
              <p className="text-[11px] text-muted-foreground">
                {preset.description}
              </p>
            )}
          </div>

          {/* Method + Path */}
          <div className="grid grid-cols-[120px_1fr] gap-3">
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Method
              </Label>
              <Select
                value={method}
                onValueChange={(v) => onMethodChange(v as HttpMethod)}
              >
                <SelectTrigger className="text-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GET" className="text-mono text-xs">GET</SelectItem>
                  <SelectItem value="POST" className="text-mono text-xs">POST</SelectItem>
                  <SelectItem value="PATCH" className="text-mono text-xs">PATCH</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Path
              </Label>
              <Input
                value={path}
                onChange={(e) => onPathChange(e.target.value)}
                className="text-mono text-xs"
                placeholder="/api/v1/…"
                spellCheck={false}
              />
            </div>
          </div>

          {/* JSON body */}
          {method !== "GET" && (
            <div className="space-y-2">
              <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                JSON body
              </Label>
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={8}
                spellCheck={false}
                className="text-mono text-xs leading-relaxed"
                placeholder='{ "key": "value" }'
              />
            </div>
          )}

          {/* Action row */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Each call increments <code className="text-mono text-foreground">totalRequests</code>{" "}
              + records an audit event.
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={copyAsCurl}
                disabled={!path}
              >
                <Copy className="size-3.5" />
                Copy as cURL
              </Button>
              <Button size="sm" onClick={send} disabled={sending || !path}>
                {sending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                Send request
              </Button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-error/40 bg-error/10 p-3 text-xs text-error">
              <XCircle className="mt-0.5 size-3.5 shrink-0" />
              <span className="break-all text-mono">{error}</span>
            </div>
          )}

          {/* Response */}
          {response && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="space-y-3"
            >
              <Separator />
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={response.status} />
                <span className="text-mono text-xs text-muted-foreground">
                  {response.statusText}
                </span>
                <Separator orientation="vertical" className="h-4" />
                <span className="text-mono text-xs text-muted-foreground">
                  {response.durationMs} ms
                </span>
                <span className="ml-auto text-[10px] uppercase tracking-wider text-muted-foreground">
                  {formatDateTime(new Date().toISOString())}
                </span>
              </div>

              {/* Response body */}
              <div className="space-y-1.5">
                <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Response body
                </Label>
                <div className="gradient-border-card max-h-80 overflow-auto scrollbar-thin rounded-md border border-border bg-secondary/40 p-3">
                  <pre className="text-mono text-[11px] leading-relaxed">
                    <JsonView value={response.body} />
                  </pre>
                </div>
              </div>

              {/* Response headers (collapsible) */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setHeadersOpen((v) => !v)}
                  className="flex w-full items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
                  aria-expanded={headersOpen}
                >
                  <ChevronDown
                    className={`size-3 transition-transform ${
                      headersOpen ? "" : "-rotate-90"
                    }`}
                  />
                  Response headers ({Object.keys(response.headers).length})
                </button>
                {headersOpen && (
                  <div className="rounded-md border border-border bg-secondary/30 p-2">
                    {Object.entries(response.headers).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-baseline gap-2 px-1 py-0.5 text-[11px]"
                      >
                        <span className="text-mono text-info">{k}:</span>
                        <span className="min-w-0 flex-1 break-all text-mono text-muted-foreground">
                          {v}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Sub-components ---------- */

function StatusBadge({ status }: { status: number }) {
  let cls = "border-foreground/20 bg-secondary text-muted-foreground";
  let Icon = CheckCircle2;
  if (status >= 200 && status < 300) {
    cls = "border-success/30 bg-success/10 text-success";
    Icon = CheckCircle2;
  } else if (status >= 400 && status < 500) {
    cls = "border-warning/30 bg-warning/10 text-warning";
    Icon = XCircle;
  } else if (status >= 500) {
    cls = "border-error/30 bg-error/10 text-error";
    Icon = XCircle;
  }
  return (
    <Badge variant="outline" className={`rounded text-mono text-xs ${cls}`}>
      <Icon className="size-3" />
      {status}
    </Badge>
  );
}

/* ---------- JSON syntax highlighting ---------- */
/* Walks the JSON tree and renders spans: keys=text-info, strings=text-success,
 * numbers=text-warning, booleans=text-muted-foreground, null=muted. Mirrors the
 * approach used in audit-event-detail-sheet.tsx (React elements, not
 * dangerouslySetInnerHTML — safer against injected content).
 *
 * Each node is rendered as a `<div>` per "line" so the layout works inside the
 * parent `<pre>` (which gives `white-space: pre`). The opening line carries
 * the optional key + open brace; the closing line carries the close brace + a
 * trailing comma when needed. */

function JsonView({ value }: { value: unknown }) {
  return <JsonNode name={null} value={value} depth={0} isLast />;
}

function JsonNode({
  name,
  value,
  depth,
  isLast,
}: {
  name: string | null;
  value: unknown;
  depth: number;
  isLast: boolean;
}): ReactNode {
  const indent = "  ".repeat(depth);
  const comma = isLast ? null : <span className="text-muted-foreground">,</span>;
  const keyPrefix =
    name != null ? (
      <>
        <span className="text-info">&quot;{name}&quot;</span>
        <span className="text-muted-foreground">: </span>
      </>
    ) : null;

  if (value === null) {
    return (
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-muted-foreground">null</span>
        {comma}
      </div>
    );
  }
  if (typeof value === "string") {
    return (
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-success">&quot;{value}&quot;</span>
        {comma}
      </div>
    );
  }
  if (typeof value === "number") {
    return (
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-warning">{String(value)}</span>
        {comma}
      </div>
    );
  }
  if (typeof value === "boolean") {
    return (
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-muted-foreground">{String(value)}</span>
        {comma}
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries = isArray
    ? value.map((v, i) => [String(i), v] as [string, unknown])
    : value && typeof value === "object"
      ? Object.entries(value as Record<string, unknown>)
      : [];

  if (entries.length === 0) {
    return (
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-muted-foreground">
          {isArray ? "[]" : "{}"}
        </span>
        {comma}
      </div>
    );
  }

  return (
    <div>
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        {keyPrefix}
        <span className="text-muted-foreground">{isArray ? "[" : "{"}</span>
      </div>
      {entries.map(([k, v], i) => (
        <JsonNode
          key={k}
          name={isArray ? null : k}
          value={v}
          depth={depth + 1}
          isLast={i === entries.length - 1}
        />
      ))}
      <div>
        <span className="text-muted-foreground/0">{indent}</span>
        <span className="text-muted-foreground">{isArray ? "]" : "}"}</span>
        {comma}
      </div>
    </div>
  );
}
