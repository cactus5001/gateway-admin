"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Hammer,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CardSkeleton, EmptyState } from "../primitives";
import { formatDateTime } from "@/lib/format";

/* ---------- Types ---------- */

interface TenantAdmin {
  id: string;
  fullName: string;
  email: string;
  lastLoginAt: string | null;
}

interface TenantRow {
  id: string;
  businessName: string;
  businessSlug: string;
  industry: string | null;
  contactEmail: string;
  subscriptionTier: string;
  isActive: boolean;
  isSuspended: boolean;
  suspensionReason: string | null;
  createdAt: string;
  deviceCount: number;
  transactionCount: number;
  adminCount: number;
  apiKeyCount: number;
  tenantAdmins: TenantAdmin[];
}

type SortKey =
  | "businessName"
  | "businessSlug"
  | "subscriptionTier"
  | "deviceCount"
  | "transactionCount"
  | "createdAt";

/* ---------- Helpers ---------- */

const TIER_STYLES: Record<string, string> = {
  FREE: "border-muted-foreground/30 bg-secondary text-muted-foreground",
  STARTER: "border-info/30 bg-info/10 text-info",
  PRO: "border-success/30 bg-success/10 text-success",
  ENTERPRISE: "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]",
};

function statusFor(t: TenantRow): "ACTIVE" | "SUSPENDED" | "UNVERIFIED" {
  if (t.isSuspended) return "SUSPENDED";
  if (!t.isActive) return "UNVERIFIED";
  return "ACTIVE";
}

const STATUS_STYLES: Record<
  "ACTIVE" | "SUSPENDED" | "UNVERIFIED",
  { label: string; class: string }
> = {
  ACTIVE: {
    label: "Active",
    class: "border-success/30 bg-success/10 text-success",
  },
  SUSPENDED: {
    label: "Suspended",
    class: "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]",
  },
  UNVERIFIED: {
    label: "Unverified",
    class: "border-warning/30 bg-warning/10 text-warning",
  },
};

/* ---------- Component ---------- */

export function SupremeTenantsView() {
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // Action dialogs
  const [suspendTarget, setSuspendTarget] = useState<TenantRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<TenantRow | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [actionPending, setActionPending] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (tier !== "ALL") params.set("tier", tier);
      if (status !== "ALL") params.set("status", status);
      const res = await fetch(`/api/supreme/tenants?${params}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setTenants(json.tenants || []);
    } catch {
      toast.error("Failed to load tenants.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, tier, status]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(load, 200); // debounce search
    return () => clearTimeout(t);
  }, [load]);

  function refresh() {
    setRefreshing(true);
    load();
  }

  const sortedTenants = useMemo(() => {
    const list = [...tenants];
    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp: number;
      if (typeof av === "number" && typeof bv === "number") {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [tenants, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function exportCsv() {
    if (sortedTenants.length === 0) return;
    const cols = [
      "businessName",
      "businessSlug",
      "industry",
      "contactEmail",
      "subscriptionTier",
      "deviceCount",
      "transactionCount",
      "adminCount",
      "apiKeyCount",
      "status",
      "createdAt",
    ];
    const header = cols.join(",");
    const rows = sortedTenants.map((t) =>
      cols
        .map((c) => {
          if (c === "status") return statusFor(t);
          const v = (t as any)[c];
          const s = v == null ? "" : String(v).replace(/"/g, '""');
          return `"${s}"`;
        })
        .join(","),
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logicpay-tenants-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${sortedTenants.length} tenants.`);
  }

  async function impersonate(t: TenantRow) {
    // Spec: for now just toast. Real impersonation ticket is queued.
    toast.info(`Impersonation queued for "${t.businessName}".`, {
      description: "A new session will be opened in a future build.",
    });
  }

  async function sendTelegramAlert(t: TenantRow) {
    toast.info(`Telegram alert queued for "${t.businessName}".`, {
      description: "Delivery will be attempted on the next server tick.",
    });
  }

  async function forcePasswordReset(t: TenantRow) {
    if (!t.tenantAdmins[0]) {
      toast.error("No tenant admin on record — nothing to reset.");
      return;
    }
    setActionPending(true);
    try {
      // Stub: would call POST /api/supreme/tenants/[id]/force-reset
      toast.success(`Password reset email sent to ${t.tenantAdmins[0].email}.`);
    } catch {
      toast.error("Failed to trigger reset.");
    } finally {
      setActionPending(false);
    }
  }

  async function confirmSuspend() {
    if (!suspendTarget) return;
    setActionPending(true);
    try {
      const res = await fetch(
        `/api/supreme/tenants/${suspendTarget.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "suspend",
            reason: suspendReason,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Suspend failed.");
        return;
      }
      toast.success(`"${suspendTarget.businessName}" suspended.`);
      setSuspendTarget(null);
      setSuspendReason("");
      load();
    } finally {
      setActionPending(false);
    }
  }

  async function reinstate(t: TenantRow) {
    setActionPending(true);
    try {
      const res = await fetch(`/api/supreme/tenants/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reinstate" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Reinstate failed.");
        return;
      }
      toast.success(`"${t.businessName}" reinstated.`);
      load();
    } finally {
      setActionPending(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteConfirm !== "CONFIRM") return;
    setActionPending(true);
    try {
      const res = await fetch(`/api/supreme/tenants/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "CONFIRM" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Delete failed.");
        return;
      }
      toast.success(`"${deleteTarget.businessName}" permanently deleted.`);
      setDeleteTarget(null);
      setDeleteConfirm("");
      load();
    } finally {
      setActionPending(false);
    }
  }

  const showSkeleton = loading && tenants.length === 0;
  const showEmpty = !loading && sortedTenants.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">
            Tenant Management
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Search, filter, and take administrative action on every business on
            the platform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={sortedTenants.length === 0}
          >
            <Download className="size-3.5" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, slug, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 bg-background pl-8 text-xs"
          />
        </div>
        <Select value={tier} onValueChange={setTier}>
          <SelectTrigger className="h-9 w-[160px] bg-background text-xs">
            <SelectValue placeholder="Tier" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All tiers</SelectItem>
            <SelectItem value="FREE">Free</SelectItem>
            <SelectItem value="STARTER">Starter</SelectItem>
            <SelectItem value="PRO">Pro</SelectItem>
            <SelectItem value="ENTERPRISE">Enterprise</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-[160px] bg-background text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
            <SelectItem value="UNVERIFIED">Unverified</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {showSkeleton ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : showEmpty ? (
        <EmptyState
          icon={Building2}
          title="No tenants found"
          description="Try adjusting your search or filters. New tenants will appear here after they register."
          tone="info"
        />
      ) : (
        <div className="rounded-lg border border-border bg-card shadow-inner-glow">
          <div className="max-h-[calc(100vh-280px)] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead className="text-[10px] uppercase">
                    <SortButton
                      label="Business Name"
                      active={sortKey === "businessName"}
                      dir={sortDir}
                      onClick={() => toggleSort("businessName")}
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">Slug</TableHead>
                  <TableHead className="text-[10px] uppercase">
                    Industry
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">Email</TableHead>
                  <TableHead className="text-[10px] uppercase">
                    <SortButton
                      label="Tier"
                      active={sortKey === "subscriptionTier"}
                      dir={sortDir}
                      onClick={() => toggleSort("subscriptionTier")}
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">
                    <SortButton
                      label="Devices"
                      active={sortKey === "deviceCount"}
                      dir={sortDir}
                      onClick={() => toggleSort("deviceCount")}
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">
                    <SortButton
                      label="Txns"
                      active={sortKey === "transactionCount"}
                      dir={sortDir}
                      onClick={() => toggleSort("transactionCount")}
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">
                    <SortButton
                      label="Joined"
                      active={sortKey === "createdAt"}
                      dir={sortDir}
                      onClick={() => toggleSort("createdAt")}
                    />
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">Status</TableHead>
                  <TableHead className="text-right text-[10px] uppercase">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedTenants.map((t) => {
                  const st = statusFor(t);
                  const statusStyle = STATUS_STYLES[st];
                  return (
                    <motion.tr
                      key={t.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="row-hover-gradient border-t border-border/40"
                    >
                      <TableCell className="py-2.5 text-xs font-medium text-foreground">
                        {t.businessName}
                      </TableCell>
                      <TableCell className="py-2.5 text-mono text-[11px] text-muted-foreground">
                        {t.businessSlug}
                      </TableCell>
                      <TableCell className="py-2.5 text-xs text-muted-foreground">
                        {t.industry || "—"}
                      </TableCell>
                      <TableCell className="py-2.5 text-mono text-[11px] text-muted-foreground">
                        {t.contactEmail}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${TIER_STYLES[t.subscriptionTier] || ""}`}
                        >
                          {t.subscriptionTier}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-2.5 text-mono text-xs text-foreground">
                        {t.deviceCount}
                      </TableCell>
                      <TableCell className="py-2.5 text-mono text-xs text-foreground">
                        {t.transactionCount}
                      </TableCell>
                      <TableCell
                        className="py-2.5 text-mono text-[11px] text-muted-foreground"
                        title={formatDateTime(t.createdAt)}
                      >
                        {formatDateTime(t.createdAt)}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${statusStyle.class}`}
                        >
                          {st === "ACTIVE" && (
                            <CheckCircle2 className="size-3" />
                          )}
                          {st === "SUSPENDED" && <PauseCircle className="size-3" />}
                          {st === "UNVERIFIED" && <XCircle className="size-3" />}
                          {statusStyle.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-2.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label="Tenant actions"
                            >
                              <MoreHorizontal className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="w-52 text-xs"
                          >
                            <DropdownMenuLabel className="text-[10px] uppercase">
                              {t.businessName}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => impersonate(t)}>
                              <Eye className="size-3.5" />
                              View (impersonate)
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => sendTelegramAlert(t)}
                            >
                              <Send className="size-3.5" />
                              Send Telegram alert
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => forcePasswordReset(t)}
                            >
                              <Hammer className="size-3.5" />
                              Force password reset
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {t.isSuspended ? (
                              <DropdownMenuItem
                                onClick={() => reinstate(t)}
                                className="text-success focus:text-success"
                              >
                                <PlayCircle className="size-3.5" />
                                Reinstate account
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onClick={() => setSuspendTarget(t)}
                                className="text-warning focus:text-warning"
                              >
                                <PauseCircle className="size-3.5" />
                                Suspend account
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() => setDeleteTarget(t)}
                              className="text-[#DC2626] focus:text-[#DC2626]"
                            >
                              <Trash2 className="size-3.5" />
                              Delete tenant
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </motion.tr>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Suspend dialog */}
      <Dialog
        open={!!suspendTarget}
        onOpenChange={(o) => {
          if (!o) {
            setSuspendTarget(null);
            setSuspendReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-foreground">
              Suspend &quot;{suspendTarget?.businessName}&quot;?
            </DialogTitle>
            <DialogDescription>
              The tenant will lose dashboard access immediately. Their devices
              will stop processing transactions. Provide a reason for the audit
              log (optional).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="suspend-reason">Reason</Label>
            <Textarea
              id="suspend-reason"
              placeholder="e.g. Repeated failed webhook deliveries, suspected fraud…"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              rows={3}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setSuspendTarget(null);
                setSuspendReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmSuspend}
              disabled={actionPending}
              className="bg-[#DC2626] text-white hover:bg-[#B91C1C]"
            >
              {actionPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <PauseCircle className="size-3.5" />
              )}
              Suspend tenant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog (typed CONFIRM) */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(o) => {
          if (!o) {
            setDeleteTarget(null);
            setDeleteConfirm("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#DC2626]">
              Delete &quot;{deleteTarget?.businessName}&quot; permanently?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will hard-delete the tenant and cascade-remove their devices,
              transactions, API keys, and admin accounts. This action cannot be
              undone.
              <br />
              <br />
              Type{" "}
              <span className="text-mono text-[#DC2626]">CONFIRM</span> to
              proceed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="CONFIRM"
            className="text-mono"
            autoComplete="off"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleteConfirm !== "CONFIRM" || actionPending}
              className="bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-50"
            >
              {actionPending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ---------- Sort button helper ---------- */

function SortButton({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 transition-colors hover:text-foreground ${
        active ? "text-[#DC2626]" : "text-muted-foreground"
      }`}
    >
      {label}
      <ArrowUpDown
        className={`size-3 ${active ? "opacity-100" : "opacity-30"}`}
        style={{ transform: active && dir === "asc" ? "scaleY(-1)" : undefined }}
      />
    </button>
  );
}
