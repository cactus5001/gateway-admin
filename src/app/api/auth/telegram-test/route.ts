import { NextRequest, NextResponse } from "next/server";
import { pingTelegram } from "@/lib/telegram";

/**
 * POST /api/auth/telegram-test
 * Used by the Setup Wizard "Send Test Message" button.
 * Fires a real Telegram API call and returns success/failure inline.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { botToken, userId } = body;
    if (!botToken || !userId) {
      return NextResponse.json(
        { error: "Bot token and user ID are required." },
        { status: 422 },
      );
    }
    if (!/^\d{5,15}$/.test(String(userId).trim())) {
      return NextResponse.json(
        { error: "User ID must be 5-15 digits." },
        { status: 422 },
      );
    }
    const result = await pingTelegram(String(botToken).trim(), String(userId).trim());
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.note || "Telegram test failed. Check your bot token and user ID." },
        { status: 200 },
      );
    }
    return NextResponse.json({ ok: true, message: "Test message sent successfully." });
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: e?.message || "Test failed." },
      { status: 500 },
    );
  }
}
