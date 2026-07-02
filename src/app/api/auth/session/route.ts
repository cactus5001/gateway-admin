import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthPayload } from "@/lib/session";

/**
 * GET /api/auth/session
 * Returns the current auth state:
 *  - setupCompleted: whether the singleton admin row exists
 *  - authenticated: whether a valid auth cookie is present
 *  - admin: basic admin info when authenticated
 */
export async function GET() {
  const count = await db.adminProfile.count();
  const setupCompleted = count > 0;

  const payload = await getAuthPayload();

  if (!setupCompleted) {
    return NextResponse.json({
      setupCompleted: false,
      authenticated: false,
      admin: null,
    });
  }

  if (!payload) {
    return NextResponse.json({
      setupCompleted: true,
      authenticated: false,
      admin: null,
    });
  }

  return NextResponse.json({
    setupCompleted: true,
    authenticated: true,
    admin: {
      id: payload.adminId,
      email: payload.email,
      name: payload.name,
    },
  });
}
