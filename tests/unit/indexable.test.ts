import { describe, it, expect } from "vitest";
import { siteIsIndexable } from "@/lib/indexable";

/**
 * The failure this guards is silent: a staging or preview deploy that quietly
 * lets itself be indexed, competing with the real site or exposing unfinished
 * work. Nothing errors — it just turns up in a search result weeks later. So
 * the default (deny) and every way of overriding it are pinned here.
 */
describe("siteIsIndexable", () => {
  it("indexes a real production site", () => {
    expect(siteIsIndexable({ siteUrl: "https://example.com" })).toBe(true);
  });

  it("does not index a localhost origin", () => {
    // A production build pointed at localhost is a local test build.
    expect(siteIsIndexable({ siteUrl: "http://localhost:3000" })).toBe(false);
    expect(siteIsIndexable({ siteUrl: "http://127.0.0.1:3000" })).toBe(false);
  });

  it("does not index when no origin is set", () => {
    expect(siteIsIndexable({})).toBe(false);
    expect(siteIsIndexable({ siteUrl: "" })).toBe(false);
  });

  it("does not index a Vercel preview deploy", () => {
    // A preview has a real public URL and would be crawled like production.
    expect(siteIsIndexable({ siteUrl: "https://example.com", vercelEnv: "preview" })).toBe(false);
  });

  it("indexes a Vercel production deploy", () => {
    expect(siteIsIndexable({ siteUrl: "https://example.com", vercelEnv: "production" })).toBe(true);
  });

  it("lets an explicit flag force indexing on, overriding every heuristic", () => {
    // The escape hatch for a production host the heuristics do not recognise.
    expect(siteIsIndexable({ allow: "true", siteUrl: "http://localhost:3000" })).toBe(true);
    expect(siteIsIndexable({ allow: "1", vercelEnv: "preview", siteUrl: "https://x.com" })).toBe(true);
  });

  it("lets an explicit flag force indexing off, even on a real origin", () => {
    expect(siteIsIndexable({ allow: "false", siteUrl: "https://example.com" })).toBe(false);
    expect(siteIsIndexable({ allow: "0", siteUrl: "https://example.com" })).toBe(false);
  });

  it("ignores a flag that is neither on nor off", () => {
    // A typo'd flag falls through to the heuristics rather than being treated
    // as either answer.
    expect(siteIsIndexable({ allow: "yes please", siteUrl: "https://example.com" })).toBe(true);
    expect(siteIsIndexable({ allow: "  TRUE  ", siteUrl: "http://localhost" })).toBe(true);
  });
});
