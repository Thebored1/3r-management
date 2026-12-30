import { describe, it, expect } from "vitest";
import config from "../../next.config";
import { SITE_PAGES } from "@/seed/site";

describe("old addresses", () => {
  it("each forwards permanently to a page that exists, and hides none", async () => {
    const redirects = (await config("test").redirects?.()) ?? [];
    const slugs = SITE_PAGES.map((p) => `/${p.slug}`);
    expect(redirects.map((r) => r.source)).toEqual(expect.arrayContaining(["/integrated-waste-management", "/bio-cng-plant"]));
    for (const r of redirects) {
      expect(slugs).toContain(r.destination);
      expect(slugs).not.toContain(r.source);
      expect(r).toMatchObject({ permanent: true });
    }
  });
});
