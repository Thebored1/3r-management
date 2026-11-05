import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { verifyStripeSignature } from "@/commerce/stripe-signature";

/**
 * The webhook marks orders paid, so this check is the only thing between a
 * forged POST and free goods. Signatures are built here exactly as Stripe
 * documents them rather than with the function under test.
 */
describe("verifyStripeSignature", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ type: "payment_intent.succeeded", data: { object: { id: "pi_1" } } });
  const now = 1_800_000_000;
  const sign = (t: number, payload = body, key = secret) =>
    crypto.createHmac("sha256", key).update(`${t}.${payload}`).digest("hex");

  it("accepts a correctly signed, current event", () => {
    expect(verifyStripeSignature(body, `t=${now},v1=${sign(now)}`, secret, now)).toBe(true);
  });

  it("accepts any matching v1 while a secret is being rolled", () => {
    const header = `t=${now},v1=${sign(now, body, "whsec_old")},v1=${sign(now)},v0=abc`;
    expect(verifyStripeSignature(body, header, secret, now)).toBe(true);
  });

  it("rejects a body that was changed after signing", () => {
    expect(verifyStripeSignature(body.replace("pi_1", "pi_2"), `t=${now},v1=${sign(now)}`, secret, now)).toBe(false);
  });

  it("rejects a signature made with another secret", () => {
    expect(verifyStripeSignature(body, `t=${now},v1=${sign(now, body, "whsec_other")}`, secret, now)).toBe(false);
  });

  it("rejects a replay outside the 5-minute tolerance, either direction", () => {
    const old = now - 301;
    expect(verifyStripeSignature(body, `t=${old},v1=${sign(old)}`, secret, now)).toBe(false);
    const future = now + 301;
    expect(verifyStripeSignature(body, `t=${future},v1=${sign(future)}`, secret, now)).toBe(false);
    const edge = now - 300;
    expect(verifyStripeSignature(body, `t=${edge},v1=${sign(edge)}`, secret, now)).toBe(true);
  });

  it("returns false — never throws — on malformed headers", () => {
    for (const header of [null, "", "garbage", `t=${now}`, `v1=${sign(now)}`, `t=abc,v1=${sign(now)}`, `t=${now},v1=short`, `t=${now},v1=${sign(now)}zz`]) {
      expect(() => verifyStripeSignature(body, header, secret, now)).not.toThrow();
      expect(verifyStripeSignature(body, header, secret, now)).toBe(false);
    }
  });

  it("rejects everything when no secret is configured", () => {
    expect(verifyStripeSignature(body, `t=${now},v1=${sign(now, body, "")}`, "", now)).toBe(false);
  });
});
