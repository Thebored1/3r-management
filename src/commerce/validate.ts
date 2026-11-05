// Shape and size checks for the public commerce endpoints. Everything here is
// untrusted JSON; anything that is not exactly the expected type and size is
// refused with a message the storefront can show.

import type { CheckoutAddress, CheckoutCustomer } from "./checkout";

export const LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  addressField: 200,
  notes: 2000,
  provider: 32,
  /** Units of one variant in a cart. */
  maxQuantity: 99,
  /** Distinct lines in a cart. */
  maxLines: 50,
} as const;

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Optional string: undefined/null/"" → undefined; wrong type or too long → error. */
function optStr(v: unknown, max: number, label: string): Parsed<string | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (typeof v !== "string") return fail(`${label} must be text.`);
  const s = v.trim();
  if (s.length > max) return fail(`${label} is too long (max ${max} characters).`);
  return { ok: true, value: s || undefined };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A variant id as it appears in JSON: a positive integer or a short token (uuid/ObjectId). */
function variantId(v: unknown): string | number | null {
  if (typeof v === "number") return Number.isSafeInteger(v) && v > 0 ? v : null;
  if (typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return null;
}

export interface CartOp {
  op: "add" | "set" | "remove";
  variant: string | number;
  quantity: number;
}

export function parseCartOp(body: unknown): Parsed<CartOp> {
  if (!isObj(body)) return fail("Invalid request.");
  const op = body.op;
  if (op !== "add" && op !== "set" && op !== "remove") return fail("Unknown op");
  const variant = variantId(body.variant);
  if (variant === null) return fail("Unknown variant");
  if (op === "remove") return { ok: true, value: { op, variant, quantity: 0 } };

  const raw = body.quantity ?? (op === "add" ? 1 : undefined);
  const quantity = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
  const min = op === "add" ? 1 : 0; // set 0 removes the line
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < min || quantity > LIMITS.maxQuantity) {
    return fail(`Quantity must be a whole number from ${min} to ${LIMITS.maxQuantity}.`);
  }
  return { ok: true, value: { op, variant, quantity } };
}

export interface CheckoutFields {
  customer: CheckoutCustomer;
  address?: CheckoutAddress;
  providerName?: string;
  notes?: string;
}

export function parseCheckout(body: unknown): Parsed<CheckoutFields> {
  if (!isObj(body)) return fail("Invalid request.");
  const c = body.customer;
  if (!isObj(c)) return fail("Name and email are required.");

  const name = optStr(c.name, LIMITS.name, "Name");
  if (!name.ok) return name;
  const email = optStr(c.email, LIMITS.email, "Email");
  if (!email.ok) return email;
  if (!name.value || !email.value) return fail("Name and email are required.");
  if (!EMAIL.test(email.value)) return fail("Please enter a valid email address.");
  const phone = optStr(c.phone, LIMITS.phone, "Phone");
  if (!phone.ok) return phone;

  let address: CheckoutAddress | undefined;
  if (body.address !== undefined && body.address !== null) {
    if (!isObj(body.address)) return fail("Address is invalid.");
    address = {};
    for (const key of ["line1", "line2", "city", "region", "postalCode", "country"] as const) {
      const f = optStr(body.address[key], LIMITS.addressField, "Address");
      if (!f.ok) return f;
      if (f.value !== undefined) address[key] = f.value;
    }
  }

  const provider = optStr(body.provider, LIMITS.provider, "Payment method");
  if (!provider.ok) return provider;
  const notes = optStr(body.notes, LIMITS.notes, "Notes");
  if (!notes.ok) return notes;

  return {
    ok: true,
    value: {
      customer: { name: name.value, email: email.value, ...(phone.value ? { phone: phone.value } : {}) },
      address,
      providerName: provider.value,
      notes: notes.value,
    },
  };
}

/**
 * Fixed-window limiter, in memory. Best effort: each server instance counts on
 * its own, so it slows a scripted flood (e.g. checkout used to send confirmation
 * emails to arbitrary addresses) rather than guaranteeing a global cap.
 */
export function createRateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (key: string, now = Date.now()): boolean => {
    const entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      if (hits.size > 10_000) for (const [k, e] of hits) if (now >= e.resetAt) hits.delete(k);
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}
