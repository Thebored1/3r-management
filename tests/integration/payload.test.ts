import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Payload } from "payload";

/**
 * The path an agent actually takes: POST a plain block tree and let the
 * collection compile it.
 *
 * That compile happens in a beforeValidate hook, so it cannot be covered by
 * testing `compile()` alone - the hook is what decides whether a tree is
 * compiled, passed through, or scrubbed. Runs against a scratch SQLite file
 * created and deleted per run.
 */
let payload: Payload;
let dir: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "nextblocks-test-"));
  process.env.DATABASE_URI = `file:${join(dir, "test.db").replace(/\\/g, "/")}`;
  process.env.PAYLOAD_SECRET = "test-secret-not-used-anywhere-real";

  const [{ getPayload }, config] = await Promise.all([
    import("payload"),
    import("@/payload.config").then((m) => m.default),
  ]);
  payload = await getPayload({ config });
}, 120_000);

afterAll(async () => {
  await payload?.destroy?.();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows keeps the SQLite handle open briefly after destroy(), and
    // `force` does not cover EPERM. The directory is under the OS temp path
    // and gets collected there; failing the run over it would report a
    // passing suite as broken.
  }
});

const layoutOf = (doc: unknown) =>
  (doc as { layout: Record<string, { type: { resolvedName: string } }> }).layout;

describe("authoring a page as an agent would", () => {
  it("compiles a plain tree into editor nodes", async () => {
    const page = await payload.create({
      collection: "pages",
      data: {
        title: "About",
        slug: "about",
        _status: "published",
        layout: {
          type: "Section",
          children: [{ type: "Heading", props: { text: "About us", level: 1 } }],
        },
      } as never,
    });

    const layout = layoutOf(page);
    expect(layout.ROOT).toBeDefined();
    expect(layout.ROOT!.type.resolvedName).toBe("Section");
    // Node ids, parent links and defaults are generated server-side, so the
    // agent never has to construct them.
    expect(Object.keys(layout).length).toBeGreaterThan(1);
  });

  it("accepts already-compiled nodes unchanged", async () => {
    // The canvas saves this shape; it must not be compiled a second time.
    const { layout } = (await payload.create({
      collection: "pages",
      data: {
        title: "Prebuilt",
        slug: "prebuilt",
        layout: {
          ROOT: {
            type: { resolvedName: "Section" },
            props: {},
            nodes: [],
            parent: null,
          },
        },
      } as never,
    })) as never as { layout: Record<string, unknown> };

    expect(Object.keys(layout)).toEqual(["ROOT"]);
  });

  it("sanitises rich text on write", async () => {
    const page = await payload.create({
      collection: "pages",
      data: {
        title: "XSS",
        slug: "xss",
        layout: {
          type: "Section",
          children: [
            {
              type: "Text",
              props: { html: `<p onclick="alert(1)">hi</p><script>alert(2)</script>` },
            },
          ],
        },
      } as never,
    });

    const stored = JSON.stringify(page.layout);
    expect(stored).not.toMatch(/<\s*script/i);
    expect(stored).not.toMatch(/onclick/i);
    expect(stored).toContain("hi");
  });

  it("scrubs rich text inside already-compiled nodes too", async () => {
    // Both paths reach the renderer, so both have to be scrubbed. Covering
    // only the compile path would leave the canvas save route open.
    const page = await payload.create({
      collection: "pages",
      data: {
        title: "XSS nodes",
        slug: "xss-nodes",
        layout: {
          ROOT: {
            type: { resolvedName: "Section" },
            props: {},
            nodes: ["a"],
            parent: null,
          },
          a: {
            type: { resolvedName: "Text" },
            props: { html: `<script>alert(1)</script><p onerror="x">t</p>` },
            nodes: [],
            parent: "ROOT",
          },
        },
      } as never,
    });

    const stored = JSON.stringify(page.layout);
    expect(stored).not.toMatch(/<\s*script/i);
    expect(stored).not.toMatch(/onerror/i);
  });

  it("rejects an unknown block with the list of valid ones", async () => {
    await expect(
      payload.create({
        collection: "pages",
        data: {
          title: "Bad",
          slug: "bad",
          layout: { type: "Section", children: [{ type: "Carousel" }] },
        } as never,
      }),
    ).rejects.toThrow(/Carousel/);
  });
});

describe("drafts", () => {
  it("stays invisible to anonymous readers", async () => {
    await payload.create({
      collection: "pages",
      data: { title: "Secret", slug: "secret-draft", _status: "draft" } as never,
    });

    const { docs } = await payload.find({
      collection: "pages",
      where: { slug: { equals: "secret-draft" } },
      overrideAccess: false,
      user: null,
      depth: 0,
    });
    expect(docs).toHaveLength(0);
  });

  it("is visible once published", async () => {
    const { docs } = await payload.find({
      collection: "pages",
      where: { slug: { equals: "about" } },
      overrideAccess: false,
      user: null,
      depth: 0,
    });
    expect(docs).toHaveLength(1);
  });

  it("is reachable via getDraftPage but not getPublishedPage", async () => {
    // The preview read surfaces a draft; the public read does not — the two
    // together are what makes an authenticated preview safe.
    await payload.create({
      collection: "pages",
      data: { title: "Preview me", slug: "preview-draft", _status: "draft" } as never,
    });
    const { getPublishedPage, getDraftPage } = await import("@/lib/payload");
    expect(await getPublishedPage("preview-draft")).toBeNull();
    expect((await getDraftPage("preview-draft"))?.title).toBe("Preview me");
  });
});

describe("SEO fields", () => {
  it("stores everything a search engine and a share card need", async () => {
    const page = await payload.create({
      collection: "pages",
      data: {
        title: "Ordinary title",
        slug: "seo-page",
        _status: "published",
        meta: {
          title: "A better title for search results",
          description: "What this page is about, in a sentence.",
          canonical: "https://example.com/the-original",
          ogType: "article",
          noindex: true,
        },
      } as never,
    });

    const meta = (page as never as { meta: Record<string, unknown> }).meta;
    expect(meta.title).toBe("A better title for search results");
    expect(meta.description).toBe("What this page is about, in a sentence.");
    expect(meta.canonical).toBe("https://example.com/the-original");
    expect(meta.ogType).toBe("article");
    expect(meta.noindex).toBe(true);
  });

  it("defaults to indexable and a website share card", async () => {
    // The safe default is a page that search engines may index: an editor
    // has to opt out deliberately, not remember to opt in.
    const page = await payload.create({
      collection: "pages",
      data: { title: "Plain", slug: "seo-defaults", _status: "published" } as never,
    });
    const meta = (page as never as { meta?: Record<string, unknown> }).meta;
    expect(meta?.noindex).toBeFalsy();
    expect(meta?.ogType).toBe("website");
  });

  it("rejects a canonical that is not a full URL", async () => {
    // A relative canonical is ignored by crawlers, so it would look set and
    // do nothing - worse than leaving it blank.
    await expect(
      payload.create({
        collection: "pages",
        data: {
          title: "Bad canonical",
          slug: "bad-canonical",
          meta: { canonical: "/about" },
        } as never,
      }),
      // Matched on the field Payload names, not merely "it threw": a required
      // field or a duplicate slug would also throw and the test would pass
      // while covering nothing.
    ).rejects.toThrow(/Canonical URL/i);
  });

  it("accepts a blank canonical", async () => {
    const page = await payload.create({
      collection: "pages",
      data: { title: "No canonical", slug: "no-canonical", meta: { canonical: "" } } as never,
    });
    expect(page).toBeTruthy();
  });
});

describe("sitemap listing", () => {
  it("includes published pages", async () => {
    const { listSitemapPages } = await import("@/lib/payload");
    const slugs = (await listSitemapPages()).map((p) => p.slug);
    expect(slugs).toContain("about");
  });

  it("excludes drafts", async () => {
    // secret-draft was created unpublished earlier in this file.
    const { listSitemapPages } = await import("@/lib/payload");
    const slugs = (await listSitemapPages()).map((p) => p.slug);
    expect(slugs).not.toContain("secret-draft");
  });

  it("excludes noindex pages", async () => {
    // Listing a page in the sitemap while asking crawlers to skip it is a
    // contradiction, and Search Console reports it as an error.
    await payload.create({
      collection: "pages",
      data: {
        title: "Hidden",
        slug: "hidden-from-search",
        _status: "published",
        meta: { noindex: true },
      } as never,
    });

    const { listSitemapPages } = await import("@/lib/payload");
    const slugs = (await listSitemapPages()).map((p) => p.slug);
    expect(slugs).not.toContain("hidden-from-search");
  });

  it("carries a usable lastModified", async () => {
    const { listSitemapPages } = await import("@/lib/payload");
    const entry = (await listSitemapPages()).find((p) => p.slug === "about");
    expect(entry).toBeDefined();
    expect(Number.isNaN(new Date(entry!.updatedAt).getTime())).toBe(false);
  });
});

describe("submissions", () => {
  it("refuses a create through the public access rule", async () => {
    // The endpoint writes with overrideAccess; everyone else is denied, so a
    // POST straight to /api/submissions cannot skip the honeypot, the rate
    // limit and the validation. This is that access rule, exercised.
    await expect(
      payload.create({
        collection: "submissions",
        data: { form: "Contact", data: { name: "Sneaky" } } as never,
        overrideAccess: false,
        user: null,
      }),
    ).rejects.toThrow();
  });

  it("stores a submission when written the way the endpoint does", async () => {
    const doc = await payload.create({
      collection: "submissions",
      overrideAccess: true,
      data: {
        form: "Contact",
        name: "Ada",
        email: "ada@example.com",
        data: { name: "Ada", email: "ada@example.com", message: "Hello" },
      } as never,
    });
    expect((doc as { id: unknown }).id).toBeTruthy();

    // And it is not readable anonymously — enquiries are not public. The read
    // rule denies outright rather than returning an empty set, so this is a
    // Forbidden, which is the stronger guarantee.
    await expect(
      payload.find({ collection: "submissions", overrideAccess: false, user: null }),
    ).rejects.toThrow();
  });
});

describe("redirects", () => {
  it("stores a redirect and resolves it by path", async () => {
    await payload.create({
      collection: "redirects",
      overrideAccess: true,
      data: { from: "/old-page", to: "/new-page", permanent: true } as never,
    });
    const { getRedirect } = await import("@/lib/payload");
    expect(await getRedirect("/old-page")).toEqual({ to: "/new-page", permanent: true });
  });

  it("returns null when no redirect matches", async () => {
    const { getRedirect } = await import("@/lib/payload");
    expect(await getRedirect("/nothing-here")).toBeNull();
  });

  it("normalises the from-path to a leading slash, no trailing slash", async () => {
    const doc = (await payload.create({
      collection: "redirects",
      overrideAccess: true,
      data: { from: "bare-path/", to: "/dest" } as never,
    })) as { from: string };
    expect(doc.from).toBe("/bare-path");
  });

  it("refuses a redirect that points at its own path", async () => {
    // A self-redirect is a 3xx loop.
    await expect(
      payload.create({
        collection: "redirects",
        overrideAccess: true,
        data: { from: "/loop", to: "/loop" } as never,
      }),
    ).rejects.toThrow();
  });
});

describe("schema type", () => {
  it("defaults to an ordinary page when the field was never set", async () => {
    // Reachable for real: rows created before the field existed have no
    // value at all, and must not claim to be a Service or an Article.
    const { getPublishedPage } = await import("@/lib/payload");
    await payload.create({
      collection: "pages",
      data: { title: "Legacy", slug: "legacy-page", _status: "published" } as never,
    });
    const page = await getPublishedPage("legacy-page");
    expect(page?.meta.schemaType).toBe("page");
  });

  it("carries a chosen type through to the reader", async () => {
    const { getPublishedPage } = await import("@/lib/payload");
    await payload.create({
      collection: "pages",
      data: {
        title: "Design",
        slug: "a-service",
        _status: "published",
        meta: { schemaType: "service" },
      } as never,
    });
    expect((await getPublishedPage("a-service"))?.meta.schemaType).toBe("service");
  });

  it("refuses a value that is not one of the options", async () => {
    // This is why the reader's guard cannot be covered by a test that goes
    // through the API: the collection rejects the write first. The guard
    // stays for data written straight to the database, which does happen.
    await expect(
      payload.create({
        collection: "pages",
        data: {
          title: "Bad",
          slug: "bad-schema-type",
          meta: { schemaType: "recipe" },
        } as never,
      }),
    ).rejects.toThrow();
  });
});
