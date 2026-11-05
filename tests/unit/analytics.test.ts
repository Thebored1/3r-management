import { describe, it, expect } from "vitest";
import { analyticsFromEnv, analyticsCsp } from "@/lib/analytics";

/**
 * The failure that matters here is a beacon host missing from connect-src: the
 * script loads, appears to work, and every event is silently dropped by the
 * CSP. So the provider→hosts mapping is pinned, along with the rule that an
 * unconfigured or mistyped provider widens nothing.
 */
describe("analyticsFromEnv", () => {
  it("reads a configured provider and id", () => {
    expect(analyticsFromEnv({ provider: "ga4", id: "G-ABC123" })).toEqual({
      provider: "ga4",
      id: "G-ABC123",
    });
  });

  it("is 'none' when unset", () => {
    expect(analyticsFromEnv({})).toEqual({ provider: "none", id: "" });
  });

  it("is 'none' for an id with no provider, and a provider with no id", () => {
    // A script with no id measures nothing while still widening the CSP.
    expect(analyticsFromEnv({ id: "G-ABC123" }).provider).toBe("none");
    expect(analyticsFromEnv({ provider: "ga4" }).provider).toBe("none");
  });

  it("is 'none' for an unrecognised provider rather than emitting a broken tag", () => {
    expect(analyticsFromEnv({ provider: "mixpanel", id: "x" }).provider).toBe("none");
  });

  it("normalises case and whitespace", () => {
    expect(analyticsFromEnv({ provider: "  GA4 ", id: "  G-1 " })).toEqual({
      provider: "ga4",
      id: "G-1",
    });
  });
});

describe("analyticsCsp", () => {
  it("adds nothing when analytics is off", () => {
    expect(analyticsCsp({ provider: "none", id: "" })).toEqual({
      script: [],
      connect: [],
      img: [],
    });
  });

  it("allowlists the GA4 beacon host in connect-src", () => {
    // The one that is silently dropped by connect-src 'self' otherwise.
    const csp = analyticsCsp({ provider: "ga4", id: "G-1" });
    expect(csp.connect).toContain("https://www.google-analytics.com");
    expect(csp.script).toContain("https://www.googletagmanager.com");
  });

  it("allowlists the Plausible host", () => {
    const csp = analyticsCsp({ provider: "plausible", id: "example.com" });
    expect(csp.script).toContain("https://plausible.io");
    expect(csp.connect).toContain("https://plausible.io");
  });

  it("allowlists the GTM hosts", () => {
    const csp = analyticsCsp({ provider: "gtm", id: "GTM-1" });
    expect(csp.script).toContain("https://www.googletagmanager.com");
    expect(csp.connect).toContain("https://www.google-analytics.com");
  });
});
