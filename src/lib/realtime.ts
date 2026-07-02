/**
 * Broadcasts realtime events to the WebSocket mini-service (port 3003).
 * The mini-service holds socket.io connections to dashboard clients and
 * fans out transaction/device updates. We POST to it over localhost.
 *
 * In production this would be a Redis pub/sub; here we use a direct HTTP
 * internal call. Failures are non-fatal (realtime is best-effort).
 */

const WS_SERVICE_URL = "http://localhost:3003/broadcast";

export interface RealtimeEvent {
  type:
    | "transaction:new"
    | "transaction:update"
    | "device:new"
    | "device:update"
    | "device:paired"
    | "audit:new";
  payload: any;
}

export async function broadcast(event: RealtimeEvent): Promise<void> {
  try {
    await fetch(WS_SERVICE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // mini-service may not be running yet — non-fatal
  }
}
