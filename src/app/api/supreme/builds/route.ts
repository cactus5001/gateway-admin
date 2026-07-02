import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  requireSupremeAdmin,
  recordSystemLog,
  extractSupremeRequestMeta,
} from "@/lib/supreme-auth";

/**
 * GET /api/supreme/builds
 *   Lists every ApkRelease row sorted by builtAt DESC. Public list — but
 *   still requires supreme auth to access (this is the admin view).
 *
 * POST /api/supreme/builds
 *   Triggers a new APK build. Since there's no Docker / EAS builder in the
 *   sandbox, returns a simulated "queued" response. Records the trigger in
 *   SystemAccessLog so auditors can see when builds were requested.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireSupremeAdmin(req);
  if (response) return response;

  const builds = await db.apkRelease.findMany({
    orderBy: { builtAt: "desc" },
  });

  return NextResponse.json({
    total: builds.length,
    builds: builds.map((b) => ({
      id: b.id,
      versionName: b.versionName,
      versionCode: b.versionCode,
      easBuildId: b.easBuildId,
      downloadUrl: b.downloadUrl,
      fileSizeBytes: b.fileSizeBytes,
      sha256Checksum: b.sha256Checksum,
      releaseNotes: b.releaseNotes,
      isCurrent: b.isCurrent,
      builtAt: b.builtAt,
      createdAt: b.createdAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  const { admin, response } = await requireSupremeAdmin(req);
  if (response) return response;
  const meta = extractSupremeRequestMeta(req);

  const buildId = `sim-${Date.now()}`;
  await recordSystemLog({
    actorType: "SUPREME_ADMIN",
    actorId: admin!.id,
    actorLabel: admin!.username,
    action: "APK_BUILD_TRIGGERED",
    actionCategory: "SYSTEM",
    description: `Supreme admin ${admin!.username} triggered a new APK build (simulated)`,
    targetResourceType: "APK_RELEASE",
    targetResourceId: buildId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    requestPath: meta.requestPath,
    success: true,
  });

  return NextResponse.json({
    status: "queued",
    buildId,
    note: "Simulated — no Docker builder in sandbox",
  });
}
