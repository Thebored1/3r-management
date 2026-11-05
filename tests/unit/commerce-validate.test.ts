import { describe, it, expect } from "vitest";
import { LIMITS, createRateLimiter, parseCartOp, parseCheckout } from "@/commerce/validate";

/**
 * The cart and checkout endpoints take JSON from anyone. Quantities feed
 * straight into money arithmetic and customer fields into the database and
 * outgoing email, so wrong types and absurd sizes must be refused up front.
 */
describe("parseCartOp", () => {
  it("accepts the three operations with sane values", () => {
    expect(parseCartOp({ op: "add", variant: 7, quantity: 2 })).toEqual({ ok: true, value: { op: "add", variant: 7, quantity: 2 } });
    expect(parseCartOp({ op: "add", variant: "7" })).toEqual({ ok: true, value: { op: "add", variant: "7", quantity: 1 } });
    expect(parseCartOp({ op: "set", variant: 7, quantity: 0 })).toMatchObject({ ok: true, value: { quantity: 0 } });
    expect(parseCartOp({ op: "set", variant: 7, quantity: "3" })).toMatchObject({ ok: true, value: { quantity: 3 } });
    expect(parseCartOp({ op: "remove", variant: "abc-123" })).toMatchObject({ ok: true, value: { op: "remove" } });
  });

  it("refuses quantities that are not whole numbers in range", () => {
    for (const quantity of [0, -1, 1.5, 1e308, Infinity, NaN, LIMITS.maxQuantity + 1, "2.5", "1e9", true, [], {}]) {
      expect(parseCartOp({ op: "add", variant: 7, quantity }).ok, `add ${String(quantity)}`).toBe(false);
    }
    expect(parseCartOp({ op: "set", variant: 7, quantity: -1 }).ok).toBe(false);
    expect(parseCartOp({ op: "set", variant: 7 }).ok).toBe(false);
  });

  it("refuses unknown ops and malformed variant ids", () => {
    expect(parseCartOp({ op: "delete", variant: 7 }).ok).toBe(false);
    for (const variant of [undefined, null, 0, -3, 1.5, "", "a b", "x".repeat(65), { id: 7 }, [7]]) {
      expect(parseCartOp({ op: "add", variant, quantity: 1 }).ok, `variant ${JSON.stringify(variant)}`).toBe(false);
    }
    expect(parseCartOp(null).ok).toBe(false);
    expect(parseCartOp("add").ok).toBe(false);
  });
});

describe("parseCheckout", () => {
  const good = { customer: { name: " Jane ", email: "jane@example.com", phone: "+1 555 0100" }, address: { city: "Springfield", country: "CA" } };

  it("accepts and trims a normal checkout", () => {
    const r = parseCheckout(good);
    expect(r).toMatchObject({ ok: true, value: { customer: { name: "Jane", email: "jane@example.com" }, address: { city: "Springfield", country: "CA" } } });
  });

  it("requires a name and a plausible email", () => {
    for (const customer of [undefined, {}, { name: "J" }, { email: "j@example.com" }, { name: "J", email: "not-an-email" }, { name: "J", email: "a@b" }, { name: "   ", email: "j@example.com" }]) {
      expect(parseCheckout({ customer }).ok, JSON.stringify(customer)).toBe(false);
    }
  });

  it("refuses non-string and oversized fields", () => {
    expect(parseCheckout({ customer: { name: { $gt: "" }, email: "j@example.com" } }).ok).toBe(false);
    expect(parseCheckout({ customer: { name: "x".repeat(LIMITS.name + 1), email: "j@example.com" } }).ok).toBe(false);
    expect(parseCheckout({ ...good, notes: "x".repeat(LIMITS.notes + 1) }).ok).toBe(false);
    expect(parseCheckout({ ...good, address: { line1: 42 } }).ok).toBe(false);
    expect(parseCheckout({ ...good, address: "1 Main St" }).ok).toBe(false);
    expect(parseCheckout({ ...good, provider: ["stripe"] }).ok).toBe(false);
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per key per window, then resets", () => {
    const allow = createRateLimiter(3, 1000);
    const at = (t: number) => allow("1.2.3.4", t);
    expect([at(0), at(1), at(2), at(3)]).toEqual([true, true, true, false]);
    expect(allow("5.6.7.8", 3)).toBe(true);
    expect(at(1000)).toBe(true);
  });
});
