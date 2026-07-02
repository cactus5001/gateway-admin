import { NextRequest, NextResponse } from "next/server";
import { requireSupremeAdmin } from "@/lib/supreme-auth";

/**
 * GET /api/supreme/session
 *
 * Mirrors `/api/auth/session` but for the supreme admin session cookie
 * (`supreme_session`). Used by `useBootstrap()` to restore a supreme
 * admin's session on page reload.
 *
 * Response:
 *   200 { authenticated: boolean, admin: { id, username, fullName } | null }
 */
export async function GET(req: NextRequest) {
  const { admin, response } = await requireSupremeAdmin(req);
  if (response) {
    // Unauthorized — but this is a session-check endpoint, so we return
    // a 200 with `authenticated: false` rather than a 401. This lets the
    // client bootstrap cleanly on first load without surfacing an error.
    return NextResponse.json({ authenticated: false, admin: null });
  }

  return NextResponse.json({
    authenticated: true,
    admin: admin
      ? {
          id: admin.id,
          username: admin.username,
          fullName: admin.fullName,
        }
      : null,
  });
}
