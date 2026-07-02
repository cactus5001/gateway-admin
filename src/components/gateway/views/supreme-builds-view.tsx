"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  CheckCircle2,
  Download,
  Hammer,
  Loader2,
  Package,
  RefreshCw,
  Smartphone,
  Star,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CardSkeleton, EmptyState } from "../primitives";
import { formatBytes, formatDateTime } from "@/lib/format";

/* ---------- Types ---------- */

interface ApkRelease {
  id: string;
  versionName: string;
  versionCode: number;
  easBuildId: string;
  downloadUrl: string;
  fileSizeBytes: number | null;
  sha256Checksum: string;
  releaseNotes: string | null;
  isCurrent: boolean;
  builtAt: string;
  createdAt: string;
}

interface CurrentApkResponse {
  release: ApkRelease | null;
  default?: ApkRelease;
}

/* ---------- Component ---------- */

export function SupremeBuildsView() {
  const [current, setCurrent] = useState<ApkRelease | null>(null);
  const [builds, setBuilds] = useState<ApkRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [triggering, setTriggering] = useState(false);

  const load = useCallback(async () => {
    try {
      const [curRes, listRes] = await Promise.all([
        fetch("/api/apk/current", { cache: "no-store" }),
        fetch("/api/supreme/builds", { cache: "no-store" }),
      ]);
      if (curRes.ok) {
        const c = await curRes.json();
        setCurrent(c.release || c.default || null);
      }
      if (listRes.ok) {
        const l = await listRes.json();
        setBuilds(l.builds || []);
      }
    } catch {
      toast.error("Failed to load APK builds.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function refresh() {
    setRefreshing(true);
    load();
  }

  async function triggerBuild() {
    setTriggering(true);
    try {
      const res = await fetch("/api/supreme/builds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to trigger build.");
        return;
      }
      toast.success("Build queued (simulated — no Docker builder in sandbox).", {
        description: `Build ID: ${json.buildId}`,
      });
      // Refresh to show the new entry (simulated builds don't appear since
      // they're not persisted — but refresh anyway in case the data shape
      // changes in a future task).
      load();
    } catch {
      toast.error("Network error.");
    } finally {
      setTriggering(false);
    }
  }

  function downloadApk(url: string) {
    if (!url || url.startsWith("#")) {
      toast.info("No downloadable artifact in sandbox.");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function copyHash(hash: string) {
    navigator.clipboard
      .writeText(hash)
      .then(() => toast.success("SHA-256 copied to clipboard."))
      .catch(() => toast.error("Copy failed."));
  }

  const showSkeleton = loading;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground section-heading-accent">
            APK Build Manager
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Publish, promote, and retire Android client builds across every
            tenant device on the platform.
          </p>
        </div>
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

      {/* Current APK card */}
      {showSkeleton ? (
        <CardSkeleton />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-lg border border-[#DC2626]/30 bg-card p-6 shadow-inner-glow"
        >
          <div
            aria-hidden
            className="absolute -right-16 -top-16 size-48 rounded-full bg-[#DC2626]/8 blur-3xl"
          />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626]"
                >
                  <Star className="size-3 fill-current" />
                  Current Live Build
                </Badge>
                {current && (
                  <Badge
                    variant="outline"
                    className="border-success/30 bg-success/10 text-success"
                  >
                    v{current.versionName}
                  </Badge>
                )}
              </div>
              <h3 className="mt-3 text-lg font-semibold text-foreground">
                {current
                  ? `LogicPay Gateway Client v${current.versionName}`
                  : "No APK published yet"}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {current
                  ? current.releaseNotes || "No release notes provided."
                  : "Trigger a build to publish your first APK."}
              </p>

              {current && (
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <Stat
                    label="Version code"
                    value={String(current.versionCode)}
                  />
                  <Stat
                    label="Build ID"
                    value={current.easBuildId}
                    mono
                    truncate
                  />
                  <Stat
                    label="Size"
                    value={
                      current.fileSizeBytes
                        ? formatBytes(current.fileSizeBytes)
                        : "—"
                    }
                  />
                  <Stat
                    label="Built"
                    value={formatDateTime(current.builtAt)}
                  />
                </div>
              )}

              {current && (
                <div className="mt-3">
                  <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
                    SHA-256 checksum
                  </div>
                  <button
                    type="button"
                    onClick={() => copyHash(current.sha256Checksum)}
                    className="mt-1 block max-w-full truncate text-mono text-[11px] text-foreground hover:text-[#DC2626]"
                    title="Click to copy"
                  >
                    {current.sha256Checksum}
                  </button>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-col gap-2 lg:items-end">
              <Button
                onClick={() =>
                  current && downloadApk(current.downloadUrl)
                }
                disabled={!current}
                className="text-white"
                style={{
                  background: "linear-gradient(135deg, #DC2626, #7F1D1D)",
                }}
              >
                <Download className="size-4" />
                Download Current APK
              </Button>
              <Button
                variant="outline"
                onClick={triggerBuild}
                disabled={triggering}
              >
                {triggering ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Hammer className="size-4" />
                )}
                Trigger New Build
              </Button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Previous builds */}
      <div className="rounded-lg border border-border bg-card p-5 shadow-inner-glow">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="size-4 text-[#DC2626]" />
            <h3 className="text-sm font-semibold text-foreground">
              Previous Builds
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {builds.length} release{builds.length === 1 ? "" : "s"} on record
          </span>
        </div>
        {showSkeleton ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="skeleton-row h-10 w-full rounded"
                style={{ animationDelay: `-${i * 0.2}s` }}
              />
            ))}
          </div>
        ) : builds.length === 0 ? (
          <EmptyState
            icon={Smartphone}
            title="No previous builds"
            description="When you publish new APKs, they'll appear here. Use the Trigger New Build button above to queue one."
            tone="info"
          />
        ) : (
          <div className="max-h-[calc(100vh-560px)] min-h-[200px] overflow-y-auto scrollbar-thin">
            <Table>
              <TableHeader className="sticky top-0 bg-card">
                <TableRow>
                  <TableHead className="text-[10px] uppercase">Version</TableHead>
                  <TableHead className="text-[10px] uppercase">
                    Build Date
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">
                    SHA-256
                  </TableHead>
                  <TableHead className="text-[10px] uppercase">Size</TableHead>
                  <TableHead className="text-[10px] uppercase">Status</TableHead>
                  <TableHead className="text-right text-[10px] uppercase">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {builds.map((b) => (
                  <TableRow
                    key={b.id}
                    className="row-hover-gradient border-t border-border/40"
                  >
                    <TableCell className="py-2.5 text-mono text-xs text-foreground">
                      v{b.versionName}
                      <div className="text-[10px] text-muted-foreground">
                        code {b.versionCode}
                      </div>
                    </TableCell>
                    <TableCell
                      className="py-2.5 text-mono text-[11px] text-muted-foreground"
                      title={formatDateTime(b.builtAt)}
                    >
                      {formatDateTime(b.builtAt)}
                    </TableCell>
                    <TableCell className="py-2.5">
                      <button
                        type="button"
                        onClick={() => copyHash(b.sha256Checksum)}
                        className="block max-w-[180px] truncate text-mono text-[10px] text-muted-foreground hover:text-foreground"
                        title={b.sha256Checksum}
                      >
                        {b.sha256Checksum.slice(0, 16)}…
                      </button>
                    </TableCell>
                    <TableCell className="py-2.5 text-mono text-[11px] text-foreground">
                      {b.fileSizeBytes ? formatBytes(b.fileSizeBytes) : "—"}
                    </TableCell>
                    <TableCell className="py-2.5">
                      {b.isCurrent ? (
                        <Badge
                          variant="outline"
                          className="border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]"
                        >
                          <CheckCircle2 className="size-3" />
                          Current
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-muted-foreground/30 bg-secondary text-muted-foreground"
                        >
                          Archived
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="py-2.5 text-right">
                      <div className="flex justify-end gap-1">
                        {!b.isCurrent && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-[10px] text-warning hover:text-warning"
                            onClick={() =>
                              toast.info(
                                `Promote v${b.versionName} to current — feature pending backend support.`,
                              )
                            }
                          >
                            <Star className="size-3" />
                            Make Current
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[10px]"
                          onClick={() => downloadApk(b.downloadUrl)}
                        >
                          <Download className="size-3" />
                          Download
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[10px] text-[#DC2626] hover:text-[#DC2626]"
                          onClick={() =>
                            toast.info(
                              `Delete v${b.versionName} — feature pending backend support.`,
                            )
                          }
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Stat helper ---------- */

function Stat({
  label,
  value,
  mono,
  truncate,
}: {
  label: string;
  value: string;
  mono?: boolean;
  truncate?: boolean;
}) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-0.5 text-foreground ${mono ? "text-mono" : ""} ${
          truncate ? "truncate" : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}
