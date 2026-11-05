import { describe, it, expect } from "vitest";
import { signCartId, verifyCartToken } from "@/commerce/cart-token";

/**
 * Cart ids are sequential database ids. The cookie is only safe because the id
 * is signed: a regression here lets any visitor read, edit or check out another
 * shopper's cart by counting upwards.
 */
describe("cart cookie token", () => {
  const secret = "test-secret";

  it("round-trips an id it signed", () => {
    expect(verifyCartToken(signCartId(42, secret), secret)).toBe("42");
    expect(verifyCartToken(signCartId("abc-123", secret), secret)).toBe("abc-123");
  });

  it("rejects a bare id, which is what the cookie used to hold", () => {
    expect(verifyCartToken("42", secret)).toBeNull();
  });

  it("rejects a guessed neighbour id carrying a real signature", () => {
    const [, sig] = signCartId(42, secret).split(".");
    expect(verifyCartToken(`43.${sig}`, secret)).toBeNull();
  });

  it("rejects a tampered signature", () => {
    const token = signCartId(42, secret);
    const flipped = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
    expect(verifyCartToken(flipped, secret)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    expect(verifyCartToken(signCartId(42, "other-secret"), secret)).toBeNull();
  });

  it("rejects empty and malformed values", () => {
    for (const bad of [null, undefined, "", ".", ".sig", "42.", "42.not-base64!!"]) {
      expect(verifyCartToken(bad, secret)).toBeNull();
    }
  });
});
