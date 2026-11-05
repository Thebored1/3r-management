import { describe, it, expect } from "vitest";
import type { Metadata } from "next";
import { buildMetadata, buildTitle, ogLocale, buildLanguageAlternates, type MetadataPage, type SiteDefaults } from "@/lib/metadata";
import { normalizeOrigin, pagePath, pageUrl, absoluteUrl, SITE_URL } from "@/lib/site-url";

/**
 * Every assertion here is a fallback chain, which is the failure mode that
 * matters: nothing throws when a canonical is wrong or an og:image is
 * relative. The page renders, the tests pass, and you find out when someone
 * pastes a link into WhatsApp and gets a bare blue line.
 */

const site: SiteDefaults = {
  name: "Studio",
  description: "Site-wide description.",
};

/**
 * Next types `twitter` as a union where only some members carry `card`, so
 * reading it needs a narrow. Done once here rather than at each assertion.
 */
const twitterCard = (meta: Metadata): string | undefined =>
  (meta.twitter as { card?: string } | undefined)?.card;

/** og:image is typed as one-or-many; the site only ever emits an array. */
const ogImage = (meta: Metadata): Record<string, unknown> | undefined =>
  (meta.openGraph?.images as Record<string, unknown>[] | undefined)?.[0];

const page = (over: Partial<MetadataPage["meta"]> = {}, rest: Partial<MetadataPage> = {}): MetadataPage => ({
  title: "About",
  slug: "about",
  meta: {
    title: "",
    description: "",
    image: "",
    imageAlt: "",
    canonical: "",
    ogType: "website",
    schemaType: "page",
    noindex: false,
    customSchema: "",
    ...over,
  },
  ...rest,
});

describe("buildTitle", () => {
  it("appends the site name", () => {
    expect(buildTitle(page(), site)).toBe("About — Studio");
  });

  it("prefers an explicit meta title, untouched", () => {
    // Set precisely when the page title is wrong for a search result, so it
    // must not have the site name bolted on afterwards.
    expect(buildTitle(page({ title: "A title written for search results" }), site)).toBe(
      "A title written for search results",
    );
  });

  it("does not repeat the site name", () => {
    expect(buildTitle(page({}, { title: "Studio" }), site)).toBe("Studio");
  });

  it("ignores case when comparing to the site name", () => {
    expect(buildTitle(page({}, { title: "STUDIO" }), site)).toBe("STUDIO");
  });

  it("copes with no site name", () => {
    expect(buildTitle(page(), { ...site, name: "" })).toBe("About");
  });

  it("treats a whitespace-only meta title as unset", () => {
    expect(buildTitle(page({ title: "   " }), site)).toBe("About — Studio");
  });
});

describe("buildMetadata", () => {
  it("falls back to the site description", () => {
    expect(buildMetadata(page(), site).description).toBe("Site-wide description.");
  });

  it("prefers the page description", () => {
    expect(buildMetadata(page({ description: "About this studio." }), site).description).toBe(
      "About this studio.",
    );
  });

  describe("canonical", () => {
    it("defaults to the page's own URL", () => {
      expect(buildMetadata(page(), site).alternates?.canonical).toBe(`${SITE_URL}/about`);
    });

    it("uses the page's own canonical when set", () => {
      const meta = buildMetadata(page({ canonical: "https://example.com/original" }), site);
      expect(meta.alternates?.canonical).toBe("https://example.com/original");
    });

    it("is the bare origin for the home page", () => {
      expect(buildMetadata(page({}, { slug: "home" }), site).alternates?.canonical).toBe(
        `${SITE_URL}/`,
      );
    });

    it("is always absolute", () => {
      // A relative canonical is ignored by crawlers.
      const value = String(buildMetadata(page(), site).alternates?.canonical);
      expect(value.startsWith("http")).toBe(true);
    });
  });

  describe("robots", () => {
    it("is indexable by default", () => {
      expect(buildMetadata(page(), site).robots).toEqual({ index: true, follow: true });
    });

    it("honours noindex but keeps following links", () => {
      // Out of the index, still passing value onward from its links.
      expect(buildMetadata(page({ noindex: true }), site).robots).toEqual({
        index: false,
        follow: true,
      });
    });

    it("blocks the whole environment when not indexable, dropping follow too", () => {
      // A staging deploy: nothing on it is worth crawling onward to, and the
      // point is to keep every URL out — so unlike a page's own noindex, this
      // does not keep follow.
      expect(buildMetadata(page(), { ...site, indexable: false }).robots).toEqual({
        index: false,
        follow: false,
      });
    });

    it("overrides even a page that wanted to be indexed", () => {
      expect(
        buildMetadata(page({ noindex: false }), { ...site, indexable: false }).robots,
      ).toEqual({ index: false, follow: false });
    });

    it("treats a missing indexable flag as indexable", () => {
      // Callers that do not pass it keep the old behaviour.
      expect(buildMetadata(page(), { ...site, indexable: undefined }).robots).toEqual({
        index: true,
        follow: true,
      });
    });
  });

  describe("share card", () => {
    it("makes a relative image absolute", () => {
      const meta = buildMetadata(page({ image: "/media/hero.jpg" }), site);
      expect(meta.openGraph?.images).toMatchObject([{ url: `${SITE_URL}/media/hero.jpg` }]);
    });

    it("leaves an already absolute image alone", () => {
      // A storage adapter may serve uploads from its own host.
      const meta = buildMetadata(page({ image: "https://cdn.example.com/a.jpg" }), site);
      expect(meta.openGraph?.images).toMatchObject([{ url: "https://cdn.example.com/a.jpg" }]);
    });

    it("falls back to the site default image", () => {
      const meta = buildMetadata(page(), { ...site, defaultImage: "/media/default.jpg" });
      expect(meta.openGraph?.images).toMatchObject([{ url: `${SITE_URL}/media/default.jpg` }]);
    });

    it("prefers the page image over the default", () => {
      const meta = buildMetadata(page({ image: "/media/page.jpg" }), {
        ...site,
        defaultImage: "/media/default.jpg",
      });
      expect(meta.openGraph?.images).toMatchObject([{ url: `${SITE_URL}/media/page.jpg` }]);
    });

    it("uses the large twitter card when there is an image", () => {
      expect(twitterCard(buildMetadata(page({ image: "/a.jpg" }), site))).toBe(
        "summary_large_image",
      );
    });

    it("drops to the small card with no image", () => {
      // summary_large_image with nothing to show renders worse than summary.
      expect(twitterCard(buildMetadata(page(), site))).toBe("summary");
      expect(buildMetadata(page(), site).openGraph?.images).toBeUndefined();
    });

    it("carries the og type", () => {
      expect(buildMetadata(page({ ogType: "article" }), site).openGraph).toMatchObject({
        type: "article",
      });
      expect(buildMetadata(page(), site).openGraph).toMatchObject({ type: "website" });
    });

    it("carries the upload's dimensions, so the card lays out before it loads", () => {
      const meta = buildMetadata(
        page({ image: "/media/hero.jpg", imageWidth: 1200, imageHeight: 630 }),
        site,
      );
      expect(meta.openGraph?.images).toMatchObject([{ width: 1200, height: 630 }]);
    });

    it("omits dimensions when the upload did not report both", () => {
      // Half a pair describes nothing, and a wrong height is worse than none.
      const meta = buildMetadata(page({ image: "/media/hero.jpg", imageWidth: 1200 }), site);
      expect(ogImage(meta)).not.toHaveProperty("width");
    });

    it("does not describe the default image with the page image's dimensions", () => {
      // The fallback is a different picture. Its numbers would be a lie about
      // the one actually being served.
      const meta = buildMetadata(page({ imageWidth: 1200, imageHeight: 630 }), {
        ...site,
        defaultImage: "/media/default.jpg",
      });
      expect(ogImage(meta)).not.toHaveProperty("width");
    });

    it("uses the upload's alt text on the share card", () => {
      const meta = buildMetadata(page({ image: "/a.jpg", imageAlt: "A lit workshop" }), site);
      expect(meta.openGraph?.images).toMatchObject([{ alt: "A lit workshop" }]);
    });

    it("falls back to the title rather than shipping a card with no alt", () => {
      const meta = buildMetadata(page({ image: "/a.jpg" }), site);
      expect(meta.openGraph?.images).toMatchObject([{ alt: "About — Studio" }]);
    });

    it("attributes the card to the site's account, with one @", () => {
      const meta = buildMetadata(page(), { ...site, twitterHandle: "example" });
      expect(meta.twitter).toMatchObject({ site: "@example", creator: "@example" });
    });

    it("omits the attribution when there is no handle", () => {
      // An empty twitter:site renders as a broken attribution on the card.
      expect(buildMetadata(page(), site).twitter).not.toHaveProperty("site");
    });

    it("points og:url at the canonical, not the raw page URL", () => {
      const meta = buildMetadata(page({ canonical: "https://example.com/original" }), site);
      expect(meta.openGraph).toMatchObject({ url: "https://example.com/original" });
    });
  });
});

describe("hreflang alternates", () => {
  it("emits nothing when no alternate locales are set", () => {
    expect(buildLanguageAlternates(`${SITE_URL}/about`, "en", [])).toBeUndefined();
    expect(buildLanguageAlternates(`${SITE_URL}/about`, "en", undefined)).toBeUndefined();
    // ...and the metadata carries no languages key.
    expect(buildMetadata(page(), site).alternates?.languages).toBeUndefined();
  });

  it("includes the primary locale, each alternate, and x-default — all at the canonical", () => {
    const langs = buildLanguageAlternates("https://x.com/p", "en-GB", ["en-CA", "en-US"]);
    expect(langs).toEqual({
      "en-GB": "https://x.com/p",
      "en-CA": "https://x.com/p",
      "en-US": "https://x.com/p",
      "x-default": "https://x.com/p",
    });
  });

  it("dedupes and ignores blanks", () => {
    const langs = buildLanguageAlternates("https://x.com/p", "en-CA", ["en-CA", "  ", "en-US"]);
    expect(Object.keys(langs!).sort()).toEqual(["en-CA", "en-US", "x-default"]);
  });

  it("reaches the metadata, pointing every tag at the page's canonical", () => {
    const meta = buildMetadata(page(), { ...site, locale: "en-CA", alternateLocales: ["en-US"] });
    expect(meta.alternates?.languages).toEqual({
      "en-CA": `${SITE_URL}/about`,
      "en-US": `${SITE_URL}/about`,
      "x-default": `${SITE_URL}/about`,
    });
  });
});

describe("site-url", () => {
  it("strips a trailing slash", () => {
    expect(normalizeOrigin("https://example.com/")).toBe("https://example.com");
  });

  it("adds a scheme to a bare host", () => {
    // "example.com/about" is not a URL, and would break every canonical.
    expect(normalizeOrigin("example.com")).toBe("https://example.com");
  });

  it("maps home to the root path", () => {
    expect(pagePath("home")).toBe("/");
    expect(pagePath("")).toBe("/");
  });

  it("keeps nested slugs", () => {
    expect(pagePath("services/design")).toBe("/services/design");
    expect(pageUrl("services/design")).toBe(`${SITE_URL}/services/design`);
  });

  it("tolerates slashes around a slug", () => {
    expect(pagePath("/about/")).toBe("/about");
  });

  it("returns undefined rather than a bare origin for a missing image", () => {
    // Emitting the origin alone as og:image would show the wrong thing
    // instead of nothing.
    expect(absoluteUrl("")).toBeUndefined();
    expect(absoluteUrl(null)).toBeUndefined();
    expect(absoluteUrl(undefined)).toBeUndefined();
  });

  it("joins a path missing its leading slash", () => {
    expect(absoluteUrl("media/a.jpg")).toBe(`${SITE_URL}/media/a.jpg`);
  });
});

describe("og:locale", () => {
  it("converts BCP 47 to the underscored form Open Graph specifies", () => {
    expect(ogLocale("en-GB")).toBe("en_GB");
    expect(ogLocale("pt-br")).toBe("pt_BR");
  });

  it("accepts a value already underscored", () => {
    expect(ogLocale("de_AT")).toBe("de_AT");
  });

  it("emits nothing for a bare language rather than inventing a country", () => {
    // `en` has no valid og:locale form. Guessing en_US would be a wrong claim
    // about a British site, and the lang attribute already carries the truth.
    expect(ogLocale("en")).toBeUndefined();
    expect(ogLocale("")).toBeUndefined();
    expect(ogLocale("   ")).toBeUndefined();
  });

  it("reaches the metadata only when it has a region", () => {
    expect(buildMetadata(page(), { ...site, locale: "en-GB" }).openGraph).toMatchObject({
      locale: "en_GB",
    });
    expect(buildMetadata(page(), { ...site, locale: "en" }).openGraph?.locale).toBeUndefined();
  });
});
