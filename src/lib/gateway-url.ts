/**
 * Auto-detect the gateway base URL.
 * Priority: NEXT_PUBLIC_GATEWAY_URL > VERCEL_URL > request origin > localhost:3000
 */
export function getGatewayBaseUrl(request?: Request): string {
  if (process.env.NEXT_PUBLIC_GATEWAY_URL) {
    return process.env.NEXT_PUBLIC_GATEWAY_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  if (request) {
    const url = new URL(request.url);
    return `${url.protocol}//${url.host}`;
  }
  return "http://localhost:3000";
}
