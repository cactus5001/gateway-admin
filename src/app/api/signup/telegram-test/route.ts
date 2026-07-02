import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/signup/telegram-test
 *
 * Used by the Signup Wizard (Step 3) to verify the tenant's Telegram
 * bot token + chat ID can actually deliver a message before we commit
 * the tenant row to the database.
 *
 * Calls the Telegram Bot API `sendMessage` directly (no internal helper)
 * so the response surfaces Telegram's own error description on failure.
 *
 * Request body: { botToken, chatId, businessName }
 * Response (200): { success: true }
 * Response (400): { success: false, error: "<telegram description>" }
 * Response (422): { success: false, error: "Bot token and chat ID are required." }
 * Response (500): { success: false, error: "<message>" }
 */

interface TelegramTestBody {
  botToken?: unknown;
  chatId?: unknown;
  businessName?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as TelegramTestBody;

    const botToken =
      typeof body.botToken === "string" ? body.botToken.trim() : "";
    const chatId =
      typeof body.chatId === "string" ? body.chatId.trim() : "";
    const businessName =
      typeof body.businessName === "string" && body.businessName.trim().length > 0
        ? body.businessName.trim()
        : "there";

    if (!botToken || !chatId) {
      return NextResponse.json(
        {
          success: false,
          error: "Bot token and chat ID are required.",
        },
        { status: 422 },
      );
    }

    const tgUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text:
          "✅ LogicPay Verification — Your Telegram is connected! Welcome to LogicPay, " +
          businessName +
          ".",
      }),
    });

    if (tgRes.ok) {
      return NextResponse.json({ success: true });
    }

    // Surface Telegram's own error description when available.
    const errJson = (await tgRes.json().catch(() => ({}))) as {
      description?: string;
    };
    return NextResponse.json(
      {
        success: false,
        error: errJson.description || "Telegram API error",
      },
      { status: 400 },
    );
  } catch (e: any) {
    return NextResponse.json(
      { success: false, error: e?.message || "Telegram test failed." },
      { status: 500 },
    );
  }
}
