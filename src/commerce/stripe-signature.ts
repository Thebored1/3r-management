import crypto from "node:crypto";

// Stripe webhook signature check, per Stripe's documented scheme, without the SDK.
// Header: `t=<unix seconds>,v1=<hex hmac>[,v1=<hex hmac>…][,v0=…]`, where each v1
// is HMAC-SHA256(secret, `${t}.${rawBody}`). Several v1 values appear while a
// secret is being rolled; any one matching is enough.

/** Stripe's own default tolerance: reject events signed more than 5 minutes away. */
export const STRIPE_TOLERANCE_SECONDS = 300;

export function verifyStripeSignature(
  rawBody: string,
  header: string | null | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = STRIPE_TOLERANCE_SECONDS,
): boolean {
  if (!header || !secret) return false;
  let timestamp: number | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t" && /^\d+$/.test(value)) timestamp = Number(value);
    else if (key === "v1" && /^[0-9a-f]{64}$/i.test(value)) signatures.push(value.toLowerCase());
  }
  if (timestamp === null || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false; // replayed or badly skewed

  const expected = Buffer.from(
    crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex"),
  );
  return signatures.some((sig) => crypto.timingSafeEqual(Buffer.from(sig), expected));
}
