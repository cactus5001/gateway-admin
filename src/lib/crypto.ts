import bcrypt from "bcryptjs";
import crypto from "crypto";

/** bcrypt cost factors per spec */
export const BCRYPT_COST_PASSWORD = 12;
export const BCRYPT_COST_2FA = 10;

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, BCRYPT_COST_PASSWORD);
}

export function verifyPassword(plain: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(plain, hash);
  } catch {
    return false;
  }
}

export function hash2faCode(plain: string): string {
  return bcrypt.hashSync(plain, BCRYPT_COST_2FA);
}

export function verify2faCode(plain: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(plain, hash);
  } catch {
    return false;
  }
}

/** Cryptographically secure 6-digit 2FA code */
export function generate2faCode(): string {
  const buf = crypto.randomBytes(4);
  const num = buf.readUInt32BE(0) % 900000;
  return (100000 + num).toString();
}

/** SHA-256 hex of an arbitrary string */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Generate a merchant API key: pgw_live_ + 32 hex chars (64 total) */
export function generateApiKey(): string {
  return "pgw_live_" + crypto.randomBytes(32).toString("hex");
}

/** Last-4 preview for display, e.g. "...ab3f" */
export function keyPreview(fullKey: string): string {
  return fullKey.slice(-4);
}

/** HMAC-SHA256 hex signature for webhook signing */
export function hmacSignature(secret: string, body: string): string {
  return "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");
}

/** Timing-safe signature comparison */
export function safeCompareSignature(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/** Generate a pairing token: UUID + timestamp HMAC */
export function generatePairingToken(): string {
  const random = crypto.randomUUID();
  const ts = Date.now().toString(36);
  const hmac = crypto.createHmac("sha256", "gateway-pairing-salt").update(random + ts).digest("hex").slice(0, 16);
  return `pgw_pair_${random}_${ts}_${hmac}`;
}
