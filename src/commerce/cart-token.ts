import crypto from "node:crypto";

// The `cart_id` cookie carries the cart's database id plus an HMAC of it.
// Database ids are sequential, so an unsigned id would let anyone read, edit or
// check out another shopper's cart by counting. Signing with the Payload secret
// makes a cookie unforgeable without adding a column to the Carts collection.

const SEP = ".";

function mac(id: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(`cart:${id}`).digest("base64url");
}

/** Cookie value for a cart id: `<id>.<signature>`. */
export function signCartId(id: string | number, secret: string): string {
  const s = String(id);
  return `${s}${SEP}${mac(s, secret)}`;
}

/** The cart id a cookie value vouches for, or null if it is missing, malformed or forged. */
export function verifyCartToken(token: string | null | undefined, secret: string): string | null {
  if (!token || !secret) return null;
  const at = token.lastIndexOf(SEP);
  if (at <= 0) return null;
  const id = token.slice(0, at);
  const given = Buffer.from(token.slice(at + 1));
  const expected = Buffer.from(mac(id, secret));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  return id;
}
