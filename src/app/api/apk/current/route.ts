import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth-guard";

/**
 * GET /api/apk/current
 * Returns the current APK release info (for the download page).
 */
export async function GET() {
  // APK page is also reachable by unauthenticated users in the spec;
  // but in our single-page app it's behind the dashboard. We still allow
  // the call without auth so the page can render publicly too.
  const release = await db.apkRelease.findFirst({
    where: { isCurrent: true },
    orderBy: { builtAt: "desc" },
  });

  if (!release) {
    // Return a sensible default so the download page can render before
    // the admin has registered a build.
    return NextResponse.json({
      release: null,
      default: {
        versionName: "1.0.3",
        versionCode: 10003,
        fileSizeBytes: 25480192,
        sha256Checksum: "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
        releaseNotes: "Initial production release. SMS + Notification listener, QR pairing, offline queue, 30s heartbeat.",
        builtAt: new Date().toISOString(),
        downloadUrl: "#download-gateway-client-v1.0.3.apk",
      },
    });
  }

  return NextResponse.json({ release });
}
