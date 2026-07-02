"use client";

import { useCallback, useEffect, useState } from "react";
import { type ReactNode } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Globe,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Receipt,
  Smartphone,
  Terminal,
  User,
  XCircle,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/stores/app-store";
import { formatBDT, formatDateTime, timeAgo } from "@/lib/format";

/* ---------- Types ---------- */

type AuditSeverity = "info" | "success" | "warning" | "error";

interface AuditEventDetail {
  id: string;
  category: string;
  action: string;
  severity: AuditSeverity;
  message: string;
  detail: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  actorId: string | null;
  targetId: string | null;
  targetType: string | null;
  createdAt: string;
  related: unknown;
}

interface RelatedTransaction {
  id: string;
  transactionId: string;
  platform: string;
  netAmount: number;
  status: string;
  createdAt: string;
}

interface RelatedDevice {
  id: string;
  deviceName: string;
  deviceModel: string | null;
  isActive: boolean;
  isPaired: boolean;
}

interface RelatedPaymentIntent {
  id: string;
  merchantRef: string | null;
  status: string;
  netAmount: number;
  platform: string;
  createdAt: string;
}

interface RelatedApiKey {
  id: string;
  label: string;
  keyPreview: string;
  isActive: boolean;
}

interface AuditEventDetailSheetProps {
  eventId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/* ---------- Style maps ---------- */

const SEVERITY_META: Record<
  AuditSeverity,
  { icon: typeof Activity; className: string; ring: string }
> = {
  info: {
    icon: Activity,
    className: "text-info",
    ring: "ring-info/30 bg-info/10",
  },
  success: {
    icon: CheckCircle2,
    className: "text-success",
    ring: "ring-success/30 bg-success/10",
  },
  warning: {
    icon: AlertTriangle,
    className: "text-warning",
    ring: "ring-warning/30 bg-warning/10",
  },
  error: {
    icon: XCircle,
    className: "text-error",
    ring: "ring-error/30 bg-error/10",
  },
};

const CATEGORY_BADGE: Record<string, string> = {
  auth: "border-info/30 bg-info/10 text-info",
  admin: "border-foreground/20 bg-secondary text-foreground",
  transaction: "border-bkash/30 bg-bkash/10 text-bkash",
  device: "border-info/30 bg-info/10 text-info",
  webhook: "border-warning/30 bg-warning/10 text-warning",
  api_key: "border-foreground/20 bg-secondary text-foreground",
  payment_intent: "border-success/30 bg-success/10 text-success",
  system: "border-muted-foreground/30 bg-muted/10 text-muted-foreground",
};

const TARGET_ICON: Record<string, typeof Smartphone> = {
  transaction: Receipt,
  device: Smartphone,
  payment_intent: CreditCard,
  api_key: KeyRound,
  admin: User,
};

/* ---------- Component ---------- */

export function AuditEventDetailSheet({
  eventId,
  open,
  onOpenChange,
}: AuditEventDetailSheetProps) {
  const [data, setData] = useState<AuditEventDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(`/api/audit-events/${eventId}`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setNotFound(true);
        setData(null);
        return;
      }
      if (!res.ok) {
        toast.error("Failed to load event detail.");
        return;
      }
      const json = (await res.json()) as AuditEventDetail;
      setData(json);
    } catch {
      toast.error("Network error.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (open && eventId) {
      setData(null);
      setRawOpen(false);
      load();
    }
  }, [open, eventId, load]);

  const copyDeepLink = useCallback(() => {
    if (!eventId) return;
    const url = `${window.location.origin}${window.location.pathname}#audit/${eventId}`;
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Deep link copied to clipboard."))
      .catch(() => toast.error("Copy failed."));
  }, [eventId]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-border bg-card p-0 sm:max-w-xl md:max-w-2xl"
      >
        {/* Header */}
        <SheetHeader className="gap-0 border-b border-border bg-gradient-to-b from-secondary/30 to-transparent px-6 pb-4 pt-6">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading event…
            </div>
          ) : notFound ? (
            <div className="py-6 text-sm text-muted-foreground">
              Audit event not found. It may have been pruned.
            </div>
          ) : data ? (
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <SeverityIcon severity={data.severity} />
                  <Badge
                    variant="outline"
                    className={`rounded text-[10px] uppercase tracking-wide ${
                      CATEGORY_BADGE[data.category] ||
                      "border-foreground/20 bg-secondary text-foreground"
                    }`}
                  >
                    {data.category}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="rounded border-foreground/20 bg-secondary text-mono text-[10px] normal-case text-muted-foreground"
                  >
                    {data.action}
                  </Badge>
                  <button
                    onClick={copyDeepLink}
                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    aria-label="Copy deep link"
                    title="Copy deep link"
                  >
                    <Link2 className="size-3.5" />
                  </button>
                </div>
                <SheetTitle className="text-base font-semibold leading-snug text-foreground">
                  {data.message}
                </SheetTitle>
                <SheetDescription className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-mono text-muted-foreground/80">
                    {data.id}
                  </span>
                  <span className="text-muted-foreground/60">·</span>
                  <Clock className="size-3" />
                  {formatDateTime(data.createdAt)}
                  <span className="text-muted-foreground/60">·</span>
                  <span className="text-muted-foreground">
                    {timeAgo(data.createdAt)}
                  </span>
                </SheetDescription>
              </div>
            </div>
          ) : null}
        </SheetHeader>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto scrollbar-thin px-6 py-5">
          {data && !loading && (
            <>
              {/* Metadata grid */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="size-3" />
                  Event metadata
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <MetaField
                    icon={<Clock className="size-3.5" />}
                    label="Created at"
                    value={formatDateTime(data.createdAt)}
                    sub={timeAgo(data.createdAt)}
                    mono
                  />
                  <MetaField
                    icon={severityIconFor(data.severity)}
                    label="Severity"
                    value={data.severity}
                    valueClassName={SEVERITY_META[data.severity]?.className}
                  />
                  <MetaField
                    icon={<Activity className="size-3.5" />}
                    label="Category"
                    value={data.category}
                  />
                  <MetaField
                    icon={<Terminal className="size-3.5" />}
                    label="Action"
                    value={data.action}
                    mono
                  />
                  <MetaField
                    icon={<User className="size-3.5" />}
                    label="Actor"
                    value={data.actorId || "system"}
                    mono
                  />
                  <MetaField
                    icon={<Globe className="size-3.5" />}
                    label="IP address"
                    value={data.ipAddress || "—"}
                    mono
                  />
                </div>
                {data.userAgent && (
                  <div className="mt-3 rounded-md border border-border bg-secondary/20 px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <Terminal className="size-3" />
                      User agent
                    </div>
                    <p
                      className="mt-1 truncate text-[11px] text-mono text-muted-foreground"
                      title={data.userAgent}
                    >
                      {data.userAgent}
                    </p>
                  </div>
                )}
              </motion.section>

              {/* Target + related entity */}
              {data.targetType && data.targetId && (
                <motion.section
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: 0.05 }}
                >
                  <h3 className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <ArrowUpRight className="size-3" />
                    Target
                  </h3>
                  <TargetCard
                    targetType={data.targetType}
                    targetId={data.targetId}
                    related={data.related}
                  />
                </motion.section>
              )}

              {/* Detail JSON inspector */}
              <motion.section
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: 0.1 }}
              >
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Terminal className="size-3" />
                  Detail payload
                </h3>
                <DetailInspector detail={data.detail} />
              </motion.section>

              {/* Raw payload fallback (only when detail is null) */}
              {data.detail == null && (
                <motion.section
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: 0.15 }}
                >
                  <button
                    type="button"
                    onClick={() => setRawOpen((p) => !p)}
                    className="flex w-full items-center justify-between rounded-md border border-border bg-secondary/20 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-secondary/40"
                    aria-expanded={rawOpen}
                  >
                    <span className="flex items-center gap-1.5">
                      <Layers className="size-3" />
                      Raw payload fallback
                    </span>
                    <ChevronDown
                      className={`size-3.5 transition-transform ${
                        rawOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {rawOpen && (
                    <div className="mt-2 space-y-2 rounded-md border border-border bg-secondary/20 p-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Action
                        </p>
                        <p className="mt-0.5 text-mono text-xs text-foreground">
                          {data.action}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Message
                        </p>
                        <p className="mt-0.5 text-sm text-foreground">
                          {data.message}
                        </p>
                      </div>
                    </div>
                  )}
                </motion.section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <SheetFooter className="border-t border-border bg-card px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/* ---------- Sub-components ---------- */

function SeverityIcon({ severity }: { severity: AuditSeverity }) {
  const meta = SEVERITY_META[severity] ?? SEVERITY_META.info;
  const Icon = meta.icon;
  return (
    <span
      className={`flex size-7 items-center justify-center rounded-full ring-1 ${meta.ring}`}
    >
      <Icon className={`size-3.5 ${meta.className}`} />
    </span>
  );
}

function severityIconFor(severity: AuditSeverity) {
  const meta = SEVERITY_META[severity] ?? SEVERITY_META.info;
  const Icon = meta.icon;
  return <Icon className={`size-3.5 ${meta.className}`} />;
}

function MetaField({
  icon,
  label,
  value,
  sub,
  mono,
  valueClassName,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  mono?: boolean;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-md border border-border bg-secondary/20 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <p
        className={`mt-1 truncate text-sm text-foreground ${
          mono ? "text-mono" : ""
        } ${valueClassName || ""}`}
        title={value}
      >
        {value}
      </p>
      {sub && (
        <p className="mt-0.5 text-[10px] text-muted-foreground">{sub}</p>
      )}
    </div>
  );
}

function TargetCard({
  targetType,
  targetId,
  related,
}: {
  targetType: string;
  targetId: string;
  related: unknown;
}) {
  const setView = useAppStore((s) => s.setView);
  const Icon = TARGET_ICON[targetType] ?? ArrowUpRight;

  const openRelated = useCallback(() => {
    if (targetType === "transaction") {
      setView("transactions");
      window.dispatchEvent(
        new CustomEvent("gw:open-txn-detail", { detail: targetId }),
      );
    } else if (targetType === "device") {
      setView("devices");
      window.dispatchEvent(
        new CustomEvent("gw:open-device-detail", { detail: targetId }),
      );
    } else if (targetType === "payment_intent") {
      setView("payment-intents");
      window.dispatchEvent(
        new CustomEvent("gw:open-intent-detail", { detail: targetId }),
      );
    } else if (targetType === "api_key") {
      setView("api-keys");
    }
  }, [targetType, targetId, setView]);

  const hasRelated = related != null;

  return (
    <button
      type="button"
      onClick={hasRelated ? openRelated : undefined}
      disabled={!hasRelated}
      className={`group w-full rounded-md border border-border bg-secondary/20 px-4 py-3 text-left transition-colors ${
        hasRelated
          ? "hover:border-info/30 hover:bg-info/5 cursor-pointer"
          : "cursor-default"
      }`}
      title={
        hasRelated
          ? `Open related ${targetType}`
          : "Related entity not available"
      }
    >
      <div className="flex items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground group-hover:text-info">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {targetType}
          </p>
          <p className="truncate text-mono text-xs text-foreground">
            {targetId}
          </p>
        </div>
        {hasRelated ? (
          <ArrowUpRight className="size-3.5 text-muted-foreground transition-colors group-hover:text-info" />
        ) : null}
      </div>
      {hasRelated && (
        <RelatedPreview
          targetType={targetType}
          related={related}
        />
      )}
    </button>
  );
}

function RelatedPreview({
  targetType,
  related,
}: {
  targetType: string;
  related: unknown;
}) {
  if (targetType === "transaction" && isRelatedTransaction(related)) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
        <span className="truncate text-muted-foreground">
          {related.transactionId}
        </span>
        <span className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="rounded text-[10px] uppercase tracking-wide"
          >
            {related.platform}
          </Badge>
          <span className="text-mono text-foreground">
            {formatBDT(related.netAmount)}
          </span>
        </span>
      </div>
    );
  }
  if (targetType === "device" && isRelatedDevice(related)) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
        <span className="truncate text-muted-foreground">
          {related.deviceName}
          {related.deviceModel ? ` · ${related.deviceModel}` : ""}
        </span>
        <Badge
          variant="outline"
          className={`rounded text-[10px] uppercase tracking-wide ${
            related.isActive
              ? "border-success/30 bg-success/10 text-success"
              : "border-error/30 bg-error/10 text-error"
          }`}
        >
          {related.isActive ? "Active" : "Inactive"}
        </Badge>
      </div>
    );
  }
  if (targetType === "payment_intent" && isRelatedPaymentIntent(related)) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
        <span className="truncate text-muted-foreground">
          {related.merchantRef || related.id}
        </span>
        <span className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="rounded text-[10px] uppercase tracking-wide"
          >
            {related.platform}
          </Badge>
          <span className="text-mono text-foreground">
            {formatBDT(related.netAmount)}
          </span>
        </span>
      </div>
    );
  }
  if (targetType === "api_key" && isRelatedApiKey(related)) {
    return (
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
        <span className="truncate text-muted-foreground">{related.label}</span>
        <span className="text-mono text-muted-foreground">
          …{related.keyPreview}
        </span>
      </div>
    );
  }
  return null;
}

/* ---------- Detail JSON inspector ---------- */

function DetailInspector({ detail }: { detail: unknown }) {
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(
    () => new Set(),
  );

  const togglePath = useCallback((path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const expandAll = useCallback(() => setCollapsedPaths(new Set()), []);

  const collapseAll = useCallback(() => {
    const all = new Set<string>();
    collectCollapsiblePaths(detail, "", all);
    setCollapsedPaths(all);
  }, [detail]);

  const copyJson = useCallback(() => {
    if (detail == null) return;
    const text = JSON.stringify(detail, null, 2);
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success("JSON copied to clipboard."))
      .catch(() => toast.error("Copy failed."));
  }, [detail]);

  if (detail == null) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-secondary/10 px-4 py-8 text-center">
        <Layers className="size-4 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">
          No detail payload recorded for this event.
        </p>
      </div>
    );
  }

  return (
    <div className="gradient-border-card overflow-hidden rounded-md border border-border bg-card">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-secondary/30 px-3 py-2">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {describeShape(detail)}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={expandAll}
          >
            Expand all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={collapseAll}
          >
            Collapse all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={copyJson}
          >
            <Copy className="size-3" />
            Copy JSON
          </Button>
        </div>
      </div>
      {/* JSON body */}
      <pre className="max-h-96 overflow-auto scrollbar-thin bg-secondary/40 p-3 text-mono text-[11px] leading-relaxed">
        <JsonNode
          name={null}
          value={detail}
          path=""
          depth={0}
          isLast
          collapsedPaths={collapsedPaths}
          onToggle={togglePath}
        />
      </pre>
    </div>
  );
}

function JsonNode({
  name,
  value,
  path,
  depth,
  isLast,
  collapsedPaths,
  onToggle,
}: {
  name: string | null;
  value: unknown;
  path: string;
  depth: number;
  isLast: boolean;
  collapsedPaths: Set<string>;
  onToggle: (path: string) => void;
}) {
  const collapsible = isObject(value) || isArray(value);
  const collapsed = collapsedPaths.has(path);

  const indent = "  ".repeat(depth);

  // Render the key prefix (when inside an object).
  const keyPrefix = name != null ? (
    <>
      <span className="text-info">"{name}"</span>
      <span className="text-muted-foreground">: </span>
    </>
  ) : null;

  // Primitive values.
  if (value === null) {
    return (
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {keyPrefix}
        <span className="text-muted-foreground">null</span>
        {!isLast && <span className="text-muted-foreground">,</span>}
      </div>
    );
  }
  if (typeof value === "string") {
    return (
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {keyPrefix}
        <span className="text-success">"{value}"</span>
        {!isLast && <span className="text-muted-foreground">,</span>}
      </div>
    );
  }
  if (typeof value === "number") {
    return (
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {keyPrefix}
        <span className="text-warning">{String(value)}</span>
        {!isLast && <span className="text-muted-foreground">,</span>}
      </div>
    );
  }
  if (typeof value === "boolean") {
    return (
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {keyPrefix}
        <span className="text-muted-foreground">{String(value)}</span>
        {!isLast && <span className="text-muted-foreground">,</span>}
      </div>
    );
  }

  // Objects + arrays.
  const open = isArray(value) ? "[" : "{";
  const close = isArray(value) ? "]" : "}";
  const entries = entriesOf(value);
  const childCount = entries.length;

  if (childCount === 0) {
    return (
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {keyPrefix}
        <span className="text-muted-foreground">
          {open}
          {close}
        </span>
        {!isLast && <span className="text-muted-foreground">,</span>}
      </div>
    );
  }

  const summary = collapsed ? (
    <span className="text-muted-foreground">
      {" "}
      {childCount} {childCount === 1 ? "item" : "items"} {close}
      {!isLast && ","}
    </span>
  ) : null;

  return (
    <div>
      <div>
        {indent && <span className="text-muted-foreground/0">{indent}</span>}
        {collapsible && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onToggle(path);
            }}
            className="mr-1 inline-flex w-3 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            aria-label={collapsed ? "Expand" : "Collapse"}
          >
            <ChevronDown
              className={`size-2.5 transition-transform ${
                collapsed ? "-rotate-90" : ""
              }`}
            />
          </button>
        )}
        {keyPrefix}
        <span className="text-muted-foreground">{open}</span>
        {summary}
      </div>
      {!collapsed && (
        <div>
          {entries.map(([k, v], i) => {
            const childPath = isArray(value)
              ? `${path}/${i}`
              : `${path}/${k}`;
            return (
              <JsonNode
                key={k ?? i}
                name={isObject(value) ? k : null}
                value={v}
                path={childPath}
                depth={depth + 1}
                isLast={i === entries.length - 1}
                collapsedPaths={collapsedPaths}
                onToggle={onToggle}
              />
            );
          })}
          <div>
            {indent && (
              <span className="text-muted-foreground/0">{indent}</span>
            )}
            <span className="text-muted-foreground">{close}</span>
            {!isLast && <span className="text-muted-foreground">,</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Type guards + helpers ---------- */

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isArray(v: unknown): v is unknown[] {
  return Array.isArray(v);
}

function entriesOf(v: unknown): [string | null, unknown][] {
  if (isArray(v)) {
    return v.map((item, i) => [String(i), item] as [string, unknown]);
  }
  if (isObject(v)) {
    return Object.entries(v);
  }
  return [];
}

function collectCollapsiblePaths(
  v: unknown,
  path: string,
  out: Set<string>,
): void {
  if (isArray(v)) {
    if (v.length > 0) {
      out.add(path);
      v.forEach((item, i) =>
        collectCollapsiblePaths(item, `${path}/${i}`, out),
      );
    }
  } else if (typeof v === "object" && v !== null) {
    const entries = Object.entries(v);
    if (entries.length > 0) {
      out.add(path);
      for (const [k, val] of entries) {
        collectCollapsiblePaths(val, `${path}/${k}`, out);
      }
    }
  }
}

function describeShape(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return `array · ${v.length} items`;
  if (typeof v === "object") return `object · ${Object.keys(v).length} keys`;
  return typeof v;
}

function isRelatedTransaction(v: unknown): v is RelatedTransaction {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as RelatedTransaction).transactionId === "string"
  );
}

function isRelatedDevice(v: unknown): v is RelatedDevice {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as RelatedDevice).deviceName === "string"
  );
}

function isRelatedPaymentIntent(v: unknown): v is RelatedPaymentIntent {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as RelatedPaymentIntent).platform === "string"
  );
}

function isRelatedApiKey(v: unknown): v is RelatedApiKey {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as RelatedApiKey).label === "string"
  );
}
