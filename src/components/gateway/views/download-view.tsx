"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  Hash,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../primitives";
import { formatBytes, formatDateTime } from "@/lib/format";

interface ApkRelease {
  versionName: string;
  versionCode: number;
  fileSizeBytes: number;
  sha256Checksum: string;
  releaseNotes: string;
  builtAt: string;
  downloadUrl: string;
}

export function DownloadView() {
  const [release, setRelease] = useState<ApkRelease | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/apk/current", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setRelease(data.release || data.default || null);
      })
      .catch(() => toast.error("Could not load APK info."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="animate-shimmer h-8 w-48 rounded" />
        <div className="animate-shimmer h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (!release) {
    return (
      <EmptyState
        icon={FileDown}
        title="No APK published"
        description="The Android client release will appear here once an admin uploads it."
      />
    );
  }

  function download() {
    if (!release) return;
    if (release.downloadUrl.startsWith("#")) {
      toast.info(
        "Demo build — APK not hosted in sandbox. Use a real download URL in production.",
      );
      return;
    }
    window.open(release.downloadUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          ◆ Gateway Android Client
        </h2>
        <p className="text-sm text-muted-foreground">
          The companion app that captures bKash / Nagad SMS &amp; notifications
          and forwards them to this gateway.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Release card */}
        <div className="lg:col-span-2 rounded-lg border border-border bg-card p-6 shadow-inner-glow">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-12 items-center justify-center rounded-md bg-secondary text-muted-foreground">
                <Smartphone className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  gateway-client-v{release.versionName}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Build {release.versionCode} ·{" "}
                  {formatDateTime(release.builtAt)}
                </p>
              </div>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <div>
                Size:{" "}
                <span className="text-mono text-foreground">
                  {formatBytes(release.fileSizeBytes)}
                </span>
              </div>
              <div className="mt-0.5">
                Channel:{" "}
                <span className="text-foreground">production</span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Release notes
            </h4>
            <p className="rounded-md border border-border bg-secondary/30 p-3 text-xs leading-relaxed text-foreground">
              {release.releaseNotes}
            </p>
          </div>

          <div className="mt-5 space-y-2">
            <h4 className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
              <Hash className="size-3" />
              SHA-256 checksum
            </h4>
            <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/30 p-3">
              <code className="min-w-0 flex-1 break-all text-mono text-[10px] text-foreground">
                {release.sha256Checksum}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard
                    .writeText(release.sha256Checksum)
                    .then(() => toast.success("Checksum copied."))
                    .catch(() => toast.error("Copy failed."));
                }}
                aria-label="Copy checksum"
                className="rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          </div>

          <Button
            onClick={download}
            className="mt-6 w-full active:scale-[0.99]"
            size="lg"
          >
            <Download className="size-4" />
            Download APK — gateway-client-v{release.versionName}.apk
          </Button>
          {release.downloadUrl.startsWith("#") && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-warning">
              <AlertTriangle className="size-3" />
              Sandbox demo build — the file isn&apos;t actually hosted here.
            </p>
          )}
        </div>

        {/* Instructions + requirements */}
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <h4 className="text-sm font-semibold text-foreground">
              Installation
            </h4>
            <ol className="mt-3 space-y-2 text-xs text-muted-foreground">
              {[
                "Download the APK file above.",
                "On your Android device, enable \"Install unknown apps\" for your browser.",
                "Open the downloaded file and tap Install.",
                "Open Gateway Client and scan the QR code from the Devices page.",
                "Grant SMS and Notification Listener permissions when prompted.",
              ].map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <span className="text-foreground">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-border bg-card p-6 shadow-inner-glow">
            <h4 className="text-sm font-semibold text-foreground">
              Requirements
            </h4>
            <ul className="mt-3 space-y-2 text-xs">
              {[
                ["Android 8.0+", "OS minimum"],
                ["SMS permission", "Read incoming bKash/Nagad SMS"],
                ["Notification Listener", "Capture Nagad push notifications"],
                ["Internet", "Heartbeat + upload captures"],
                ["Single-SIM slot", "Recommended for reliability"],
              ].map(([label, desc]) => (
                <li
                  key={label}
                  className="flex items-start gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2"
                >
                  <CheckCircle2 className="mt-0.5 size-3.5 text-success" />
                  <div>
                    <div className="text-foreground">{label}</div>
                    <div className="text-muted-foreground">{desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
