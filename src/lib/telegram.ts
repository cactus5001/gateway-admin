/**
 * Telegram Bot API client.
 * Sends 2FA codes and lockout alerts to the admin.
 * In this sandbox, real Telegram delivery requires a valid bot token +
 * chat id. We gracefully degrade: if delivery fails, the calling route
 * surfaces the code to the admin UI (dev mode) so the flow can be tested.
 */

export interface TelegramResult {
  ok: boolean;
  note?: string;
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
): Promise<TelegramResult> {
  try {
    if (!botToken || !chatId) {
      return { ok: false, note: "Missing bot token or chat id." };
    }
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "Markdown",
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        note: `Telegram API ${res.status}: ${errText.slice(0, 200)}`,
      };
    }
    return { ok: true };
  } catch (e: any) {
    return {
      ok: false,
      note: e?.name === "AbortError" ? "Telegram request timed out." : (e?.message || "Telegram request failed."),
    };
  }
}

/** Lightweight ping used by the setup wizard's "Send Test Message" button */
export async function pingTelegram(
  botToken: string,
  chatId: string,
): Promise<TelegramResult> {
  return sendTelegramMessage(
    botToken,
    chatId,
    "✅ *LogicPay test message*\n\nYour Telegram 2FA configuration is working correctly.",
  );
}
