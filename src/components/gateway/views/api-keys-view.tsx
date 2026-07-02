"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  BarChart3,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "../primitives";
import { ApiKeyTestConsole } from "../api-key-test-console";
import { ApiKeyUsageSheet } from "../api-key-usage-sheet";
import { formatDateTime, formatNumber, timeAgo } from "@/lib/format";

interface KeyRow {
  id: string;
  label: string;
  keyPrefix: string;
  keyPreview: string;
  allowedIps: string[] | null;
  webhookUrl: string | null;
  isActive: boolean;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  rateLimitPerMinute: number;
  hasWebhookSecret: boolean;
}

function maskKey(prefix: string, preview: string): string {
  if (!preview) return prefix + "…";
  return `${prefix}…${preview}`;
}

export function ApiKeysView() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const [newIps, setNewIps] = useState("");
  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  const [newWebhookSecret, setNewWebhookSecret] = useState("");
  const [newRate, setNewRate] = useState("60");
  const [creating, setCreating] = useState(false);

  // Show full key once
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);

  // Edit dialog
  const [editTarget, setEditTarget] = useState<KeyRow | null>(null);
  const [editWebhookUrl, setEditWebhookUrl] = useState("");
  const [editExpiry, setEditExpiry] = useState("");
  const [editRate, setEditRate] = useState("60");
  const [editIps, setEditIps] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Regenerate secret busy
  const [busyId, setBusyId] = useState<string | null>(null);

  // Test console + Usage sheet targets
  const [testTarget, setTestTarget] = useState<KeyRow | null>(null);
  const [usageTarget, setUsageTarget] = useState<KeyRow | null>(null);

  const fetchKeys = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/keys", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setKeys(json.keys || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  async function createKey() {
    if (!newLabel.trim()) {
      toast.error("Label is required.");
      return;
    }
    setCreating(true);
    try {
      const body: any = {
        label: newLabel,
        allowedIps: newIps
          ? newIps.split(",").map((s) => s.trim()).filter(Boolean)
          : undefined,
        webhookUrl: newWebhookUrl || undefined,
        webhookSecret: newWebhookSecret || undefined,
        rateLimitPerMinute: parseInt(newRate, 10) || 60,
      };
      if (newExpiry) body.expiresAt = new Date(newExpiry).toISOString();
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to create key.");
        return;
      }
      setRevealedKey(json.fullKey);
      setShowKey(false);
      // Reset form
      setCreateOpen(false);
      setNewLabel("");
      setNewExpiry("");
      setNewIps("");
      setNewWebhookUrl("");
      setNewWebhookSecret("");
      setNewRate("60");
      toast.success("API key generated. Show it once now.");
      fetchKeys();
    } catch (e: any) {
      toast.error(e?.message || "Network error.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(k: KeyRow) {
    setBusyId(k.id);
    try {
      const res = await fetch(`/api/keys/${k.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !k.isActive }),
      });
      if (!res.ok) {
        toast.error("Failed to update key.");
        return;
      }
      toast.success(k.isActive ? "Key deactivated." : "Key activated.");
      fetchKeys();
    } finally {
      setBusyId(null);
    }
  }

  async function regenerateWebhook(k: KeyRow) {
    setBusyId(k.id);
    try {
      const res = await fetch(`/api/keys/${k.id}/regenerate-webhook`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Regenerate failed.");
        return;
      }
      setRevealedSecret(json.webhookSecret);
      setShowKey(false);
      toast.success("Webhook secret regenerated. Show it once now.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteKey() {
    if (!deleteId) return;
    setBusyId(deleteId);
    setDeleteId(null);
    try {
      const res = await fetch(`/api/keys/${deleteId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Delete failed.");
        return;
      }
      toast.success("Key deleted.");
      fetchKeys();
    } finally {
      setBusyId(null);
    }
  }

  function openEdit(k: KeyRow) {
    setEditTarget(k);
    setEditWebhookUrl(k.webhookUrl || "");
    setEditExpiry(k.expiresAt ? k.expiresAt.slice(0, 10) : "");
    setEditRate(String(k.rateLimitPerMinute));
    setEditIps((k.allowedIps || []).join(", "));
  }

  async function saveEdit() {
    if (!editTarget) return;
    setSaving(true);
    try {
      const body: any = {
        webhookUrl: editWebhookUrl || null,
        rateLimitPerMinute: parseInt(editRate, 10) || 60,
        allowedIps: editIps
          ? editIps.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
      };
      if (editExpiry) {
        body.expiresAt = new Date(editExpiry).toISOString();
      } else {
        body.expiresAt = null;
      }
      const res = await fetch(`/api/keys/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        toast.error("Update failed.");
        return;
      }
      toast.success("Key updated.");
      setEditTarget(null);
      fetchKeys();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground section-heading-accent">API Keys</h2>
          <p className="text-sm text-muted-foreground">
            Merchant keys used to authenticate public payment requests.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchKeys}
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-3.5" />
            Generate New Key
          </Button>
        </div>
      </div>

      {/* Keys table */}
      <div className="gradient-border-card rounded-lg border border-border bg-card shadow-inner-glow">
        <div className="overflow-x-auto scrollbar-thin">
          <Table>
            <TableHeader className="bg-secondary/50">
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Label
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Key
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  IP allowlist
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Webhook
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Status
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Usage
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Created / Expires
                </TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ) : keys.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-12">
                    <EmptyState
                      icon={KeyRound}
                      title="No API keys yet"
                      description="Generate your first merchant key to start accepting public payment requests on the bKash/Nagad gateway."
                      tone="warning"
                      action={
                        <Button size="sm" onClick={() => setCreateOpen(true)}>
                          <Plus className="size-3.5" />
                          Generate your first key
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                keys.map((k) => (
                  <TableRow key={k.id} className="premium-table-row border-t border-border">
                    <TableCell className="py-3">
                      <div className="text-sm font-medium text-foreground">
                        {k.label}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="text-mono text-xs text-muted-foreground">
                        {maskKey(k.keyPrefix, k.keyPreview)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {k.allowedIps && k.allowedIps.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {k.allowedIps.map((ip) => (
                            <Badge
                              key={ip}
                              variant="outline"
                              className="rounded text-mono text-[10px]"
                            >
                              {ip}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Any</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {k.webhookUrl ? (
                        <div className="flex items-center gap-1.5">
                          <Webhook className="size-3 text-success" />
                          <span className="max-w-[160px] truncate text-xs text-mono text-muted-foreground">
                            {k.webhookUrl}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          k.isActive
                            ? "border-success/30 bg-success/10 text-success"
                            : "border-border bg-secondary text-muted-foreground"
                        }
                      >
                        {k.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs text-muted-foreground">
                        <span className="text-mono text-foreground">
                          {formatNumber(k.totalRequests)}
                        </span>{" "}
                        requests
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {k.lastUsedAt
                          ? `last ${timeAgo(k.lastUsedAt)}`
                          : "never used"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs text-mono text-muted-foreground">
                        {formatDateTime(k.createdAt)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {k.expiresAt
                          ? `expires ${formatDateTime(k.expiresAt)}`
                          : "no expiry"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            disabled={busyId === k.id}
                            aria-label="Key actions"
                            className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          >
                            {busyId === k.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <MoreHorizontal className="size-3.5" />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Actions
                          </DropdownMenuLabel>
                          <DropdownMenuItem onClick={() => toggleActive(k)}>
                            {k.isActive ? "Deactivate" : "Activate"}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openEdit(k)}>
                            Edit webhook / expiry / IPs
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => regenerateWebhook(k)}
                          >
                            <RefreshCw className="size-3.5" />
                            Regenerate webhook secret
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => setTestTarget(k)}>
                            <Terminal className="size-3.5" />
                            Test endpoint
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setUsageTarget(k)}>
                            <BarChart3 className="size-3.5" />
                            View usage
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-error"
                            onClick={() => setDeleteId(k.id)}
                          >
                            <Trash2 className="size-3.5" />
                            Delete key
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4" />
              Generate new API key
            </DialogTitle>
            <DialogDescription>
              The full key will be shown ONCE after creation. Store it securely.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="kLabel">Label</Label>
              <Input
                id="kLabel"
                placeholder="e.g. Production web checkout"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="kExpiry">Expiry date</Label>
                <Input
                  id="kExpiry"
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="kRate">Rate limit / min</Label>
                <Input
                  id="kRate"
                  type="number"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="kIps">IP allowlist (comma-separated)</Label>
              <Input
                id="kIps"
                placeholder="e.g. 203.0.113.42, 198.51.100.7"
                value={newIps}
                onChange={(e) => setNewIps(e.target.value)}
                className="text-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kWebhook">Webhook URL (optional)</Label>
              <Input
                id="kWebhook"
                placeholder="https://your-server.com/webhooks/gateway"
                value={newWebhookUrl}
                onChange={(e) => setNewWebhookUrl(e.target.value)}
                className="text-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kSecret">
                Webhook secret (optional, auto-generated if URL given)
              </Label>
              <Input
                id="kSecret"
                placeholder="Leave blank to auto-generate"
                value={newWebhookSecret}
                onChange={(e) => setNewWebhookSecret(e.target.value)}
                className="text-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createKey} disabled={creating || !newLabel.trim()}>
              {creating ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
              Generate key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit API key</DialogTitle>
            <DialogDescription>
              {editTarget?.label} · {editTarget ? maskKey(editTarget.keyPrefix, editTarget.keyPreview) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="eWebhook">Webhook URL</Label>
              <Input
                id="eWebhook"
                placeholder="https://your-server.com/webhooks/gateway"
                value={editWebhookUrl}
                onChange={(e) => setEditWebhookUrl(e.target.value)}
                className="text-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="eExpiry">Expiry date</Label>
                <Input
                  id="eExpiry"
                  type="date"
                  value={editExpiry}
                  onChange={(e) => setEditExpiry(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="eRate">Rate limit / min</Label>
                <Input
                  id="eRate"
                  type="number"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="eIps">IP allowlist (comma-separated)</Label>
              <Input
                id="eIps"
                value={editIps}
                onChange={(e) => setEditIps(e.target.value)}
                className="text-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={saving}>
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={!!deleteId}
        onOpenChange={(o) => !o && setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this API key?</AlertDialogTitle>
            <AlertDialogDescription>
              Any merchant integration using this key will immediately fail
              authentication. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={deleteKey}
            >
              Delete key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reveal key once */}
      <Dialog open={!!revealedKey} onOpenChange={(o) => !o && setRevealedKey(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-success">
              <KeyRound className="size-4" />
              Your new API key
            </DialogTitle>
            <DialogDescription>
              Copy this now. You will not be able to see it again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border border-warning/40 bg-warning/10 p-3">
              <div className="flex items-center gap-2 text-xs text-warning">
                <AlertTriangle className="size-3.5" />
                <span className="font-semibold">One-time view</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                The full key is shown below. After closing this dialog, only the
                masked preview will be available.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 p-3">
              <code className="min-w-0 flex-1 break-all text-mono text-xs text-foreground">
                {showKey ? revealedKey : "•".repeat(40)}
              </code>
              <button
                onClick={() => setShowKey((v) => !v)}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? "Hide key" : "Show key"}
              >
                {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
              <button
                onClick={() => {
                  if (revealedKey) {
                    navigator.clipboard
                      .writeText(revealedKey)
                      .then(() => toast.success("API key copied."))
                      .catch(() => toast.error("Copy failed."));
                  }
                }}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label="Copy key"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setRevealedKey(null)}>I&apos;ve stored it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reveal webhook secret once */}
      <Dialog
        open={!!revealedSecret}
        onOpenChange={(o) => !o && setRevealedSecret(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-success">
              <Webhook className="size-4" />
              New webhook secret
            </DialogTitle>
            <DialogDescription>
              Use this to verify incoming webhook signatures on your server.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-muted-foreground">
              <span className="font-semibold text-warning">One-time view.</span>{" "}
              Copy this now — you won&apos;t see it again.
            </div>
            <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 p-3">
              <code className="min-w-0 flex-1 break-all text-mono text-xs text-foreground">
                {showKey ? revealedSecret : "•".repeat(40)}
              </code>
              <button
                onClick={() => setShowKey((v) => !v)}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label={showKey ? "Hide secret" : "Show secret"}
              >
                {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              </button>
              <button
                onClick={() => {
                  if (revealedSecret) {
                    navigator.clipboard
                      .writeText(revealedSecret)
                      .then(() => toast.success("Webhook secret copied."))
                      .catch(() => toast.error("Copy failed."));
                  }
                }}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label="Copy secret"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setRevealedSecret(null)}>I&apos;ve stored it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Live Test Console */}
      <ApiKeyTestConsole
        apiKeyId={testTarget?.id ?? null}
        keyLabel={testTarget?.label ?? null}
        keyMasked={
          testTarget ? maskKey(testTarget.keyPrefix, testTarget.keyPreview) : null
        }
        open={!!testTarget}
        onOpenChange={(o) => !o && setTestTarget(null)}
      />

      {/* Usage Analytics Sheet */}
      <ApiKeyUsageSheet
        apiKeyId={usageTarget?.id ?? null}
        open={!!usageTarget}
        onOpenChange={(o) => !o && setUsageTarget(null)}
      />
    </div>
  );
}
