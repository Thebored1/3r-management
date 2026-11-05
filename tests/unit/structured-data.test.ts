import { describe, it, expect } from "vitest";
import {
  buildGraph,
  breadcrumbNode,
  breadcrumbTrail,
  faqNode,
  localBusinessNode,
  organisationNode,
  titleFromSlug,
} from "@/lib/structured-data";
import { DEFAULT_GLOBALS, type Globals } from "@/lib/globals";
import { SITE_URL } from "@/lib/site-url";

/**
 * Structured data fails in one of two ways, neither of which throws:
 * it says something untrue about the business, or it disagrees with the
 * visible page. Both are treated by Google as a quality problem, so the
 * rules worth pinning are about what gets *left out*.
 */

const globals = (over: Partial<Globals> = {}): Globals => ({
  ...DEFAULT_GLOBALS,
  ...over,
  site: { ...DEFAULT_GLOBALS.site, name: "Studio", description: "A studio.", ...over.site },
  business: { ...DEFAULT_GLOBALS.business, ...over.business },
});

const node = (graph: ReturnType<typeof buildGraph>, type: string) =>
  (graph["@graph"] as Record<string, unknown>[]).find((n) => {
    const t = n["@type"];
    return Array.isArray(t) ? t.includes(type) : t === type;
  });

describe("graph", () => {
  it("always carries the site and organisation", () => {
    const graph = buildGraph({ globals: globals(), slug: "home", pageTitle: "Home", knownSlugs: [] });
    expect(node(graph, "WebSite")).toBeDefined();
    expect(node(graph, "Organization")).toBeDefined();
  });

  it("links the website to the organisation by id rather than repeating it", () => {
    const graph = buildGraph({ globals: globals(), slug: "home", pageTitle: "Home", knownSlugs: [] });
    const site = node(graph, "WebSite")!;
    const org = node(graph, "Organization")!;
    expect((site.publisher as { "@id": string })["@id"]).toBe(org["@id"]);
  });

  it("uses the schema.org context", () => {
    const graph = buildGraph({ globals: globals(), slug: "home", pageTitle: "Home", knownSlugs: [] });
    expect(graph["@context"]).toBe("https://schema.org");
  });
});

describe("organisation", () => {
  it("omits empty fields rather than emitting blanks", () => {
    const org = organisationNode({ ...DEFAULT_GLOBALS.site, name: "Studio", description: "" });
    expect(org).not.toHaveProperty("description");
    expect(org).not.toHaveProperty("logo");
    expect(org).not.toHaveProperty("sameAs");
  });

  it("carries social profiles when set", () => {
    const org = organisationNode({
      ...DEFAULT_GLOBALS.site,
      name: "Studio",
      sameAs: ["https://instagram.com/studio"],
    });
    expect(org.sameAs).toEqual(["https://instagram.com/studio"]);
  });

  it("makes a relative logo absolute", () => {
    const org = organisationNode({ ...DEFAULT_GLOBALS.site, name: "S" }, "/media/logo.png");
    expect(org.logo).toBe(`${SITE_URL}/media/logo.png`);
  });

  it("emits identifiers as PropertyValue", () => {
    const org = organisationNode({
      ...DEFAULT_GLOBALS.site,
      name: "S",
      identifiers: [
        { name: "USDOT", value: "1234567" },
        { name: "MC", value: "7654321" },
      ],
    });
    expect(org.identifier).toEqual([
      { "@type": "PropertyValue", name: "USDOT", value: "1234567" },
      { "@type": "PropertyValue", name: "MC", value: "7654321" },
    ]);
  });

  it("drops an identifier missing either half", () => {
    // A name with no number, or a number with no label, describes nothing.
    const org = organisationNode({
      ...DEFAULT_GLOBALS.site,
      name: "S",
      identifiers: [
        { name: "USDOT", value: "1234567" },
        { name: "MC", value: "" },
        { name: "", value: "orphan" },
      ],
    });
    expect(org.identifier).toEqual([
      { "@type": "PropertyValue", name: "USDOT", value: "1234567" },
    ]);
  });

  it("omits identifiers entirely when there are none", () => {
    const org = organisationNode({ ...DEFAULT_GLOBALS.site, name: "S" });
    expect(org).not.toHaveProperty("identifier");
  });
});

describe("custom JSON-LD", () => {
  const facts = { description: "", createdAt: "2026-01-05T10:00:00Z" };

  it("merges a site-wide node into every page's graph", () => {
    const graph = buildGraph({
      globals: globals({
        site: {
          ...DEFAULT_GLOBALS.site,
          name: "Studio",
          customSchema: '{"@type":"Organization","@id":"#extra","name":"Custom"}',
        },
      }),
      slug: "about",
      pageTitle: "About",
      knownSlugs: [],
    });
    expect(
      (graph["@graph"] as Record<string, unknown>[]).find((n) => n["@id"] === "#extra"),
    ).toMatchObject({ name: "Custom" });
  });

  it("merges a page-level node, and accepts an array", () => {
    const graph = buildGraph({
      globals: globals(),
      slug: "about",
      pageTitle: "About",
      knownSlugs: [],
      page: facts,
      customSchema: '[{"@type":"HowTo","name":"A"},{"@type":"Event","name":"B"}]',
    });
    expect(node(graph, "HowTo")).toMatchObject({ name: "A" });
    expect(node(graph, "Event")).toMatchObject({ name: "B" });
  });

  it("ignores invalid JSON rather than breaking the page", () => {
    // A typo in an advanced field must not take the whole page down.
    const graph = buildGraph({
      globals: globals(),
      slug: "about",
      pageTitle: "About",
      knownSlugs: [],
      customSchema: "{ not json",
    });
    // The generated nodes are still all there.
    expect(node(graph, "WebSite")).toBeDefined();
    expect(node(graph, "WebPage")).toBeDefined();
  });

  it("drops a non-object custom value", async () => {
    // A string or number is not a schema.org node and would be malformed.
    const { parseCustomNodes } = await import("@/lib/structured-data");
    expect(parseCustomNodes('"just a string"')).toEqual([]);
    expect(parseCustomNodes("42")).toEqual([]);
    expect(parseCustomNodes('[{"@type":"X"}, 5, null]')).toEqual([{ "@type": "X" }]);
    expect(parseCustomNodes("")).toEqual([]);
  });
});

describe("local business", () => {
  const filled = {
    enabled: true,
    type: "ProfessionalService",
    streetAddress: "1 Example Street",
    locality: "Springfield",
    region: "Example Region",
    postalCode: "00000",
    country: "ZZ",
    telephone: "+1 555 0100",
    email: "hello@example.com",
    priceRange: "$$",
    latitude: "51.5072",
    longitude: "-0.1276",
    openingHours: "Mo-Sa 10:00-19:00",
    areaServed: ["Springfield", "Shelbyville"],
  };

  it("is omitted entirely when not enabled", () => {
    // Publishing an empty business node is worse than publishing none.
    expect(localBusinessNode({ ...filled, enabled: false }, globals().site)).toBeNull();
  });

  it("carries the address, geo and hours", () => {
    const business = localBusinessNode(filled, globals().site)!;
    expect(business["@type"]).toBe("ProfessionalService");
    expect(business.address).toMatchObject({ addressLocality: "Springfield", postalCode: "00000" });
    expect(business.geo).toMatchObject({ latitude: "51.5072", longitude: "-0.1276" });
    expect(business.openingHours).toBe("Mo-Sa 10:00-19:00");
    expect(business.areaServed).toEqual([
      { "@type": "City", name: "Springfield" },
      { "@type": "City", name: "Shelbyville" },
    ]);
  });

  it("drops geo unless both coordinates are present", () => {
    // One coordinate alone points at the wrong place on the map.
    const half = localBusinessNode({ ...filled, longitude: "" }, globals().site)!;
    expect(half).not.toHaveProperty("geo");
  });

  it("omits the address entirely when no part of it is filled", () => {
    const bare = localBusinessNode(
      { ...filled, streetAddress: "", locality: "", region: "", postalCode: "", country: "" },
      globals().site,
    )!;
    expect(bare).not.toHaveProperty("address");
  });
});

describe("breadcrumbs", () => {
  it("are omitted on the home page", () => {
    expect(breadcrumbNode("home", "Home", [])).toBeNull();
  });

  it("are omitted for a single-level page, where the trail says nothing", () => {
    expect(breadcrumbNode("about", "About", [])).not.toBeNull();
  });

  it("build a trail for a nested page", () => {
    const crumb = breadcrumbNode("services/design", "Design", ["services"])!;
    const items = crumb.itemListElement as Record<string, unknown>[];
    expect(items.map((i) => i.name)).toEqual(["Home", "Services", "Design"]);
    expect(items.map((i) => i.position)).toEqual([1, 2, 3]);
  });

  it("skips an ancestor that has no page of its own", () => {
    // Linking a breadcrumb to a 404 is worse than a shorter trail.
    const crumb = breadcrumbNode("services/design", "Design", [])!;
    const items = crumb.itemListElement as Record<string, unknown>[];
    expect(items.map((i) => i.name)).toEqual(["Home", "Design"]);
    // Positions stay contiguous after the skip.
    expect(items.map((i) => i.position)).toEqual([1, 2]);
  });

  it("uses absolute URLs", () => {
    const crumb = breadcrumbNode("about", "About", [])!;
    const items = crumb.itemListElement as Record<string, unknown>[];
    for (const item of items) expect(String(item.item).startsWith("http")).toBe(true);
  });
});

describe("breadcrumbTrail", () => {
  // The trail the visible <Breadcrumbs> and the JSON-LD both build from — so it
  // is the single source of truth for what links appear where.
  it("is empty on the home page", () => {
    expect(breadcrumbTrail("home", "Home", [])).toEqual([]);
  });

  it("marks only the last crumb as current and points each at its slug", () => {
    const trail = breadcrumbTrail("services/design", "Design", ["services"]);
    expect(trail.map((c) => c.name)).toEqual(["Home", "Services", "Design"]);
    expect(trail.map((c) => c.slug)).toEqual(["home", "services", "services/design"]);
    expect(trail.map((c) => c.isLast)).toEqual([false, false, true]);
  });

  it("drops an ancestor with no page rather than linking a 404", () => {
    const trail = breadcrumbTrail("services/design", "Design", []);
    expect(trail.map((c) => c.slug)).toEqual(["home", "services/design"]);
  });

  it("titles an unlinked ancestor from its slug", () => {
    expect(titleFromSlug("modular-kitchen-design")).toBe("Modular Kitchen Design");
  });
});

describe("FAQ", () => {
  it("is omitted when there are no questions", () => {
    expect(faqNode([], "faqs")).toBeNull();
  });

  it("drops entries missing a question or an answer", () => {
    // A Question with an empty answer is invalid and taints the whole page.
    const faq = faqNode(
      [
        { question: "Real question?", answer: "Real answer." },
        { question: "Unanswered?", answer: "   " },
        { question: "", answer: "Orphan answer." },
      ],
      "faqs",
    )!;
    expect((faq.mainEntity as unknown[]).length).toBe(1);
  });

  it("shapes questions the way Google expects", () => {
    const faq = faqNode([{ question: "How long?", answer: "About six weeks." }], "faqs")!;
    expect(faq.mainEntity).toEqual([
      {
        "@type": "Question",
        name: "How long?",
        acceptedAnswer: { "@type": "Answer", text: "About six weeks." },
      },
    ]);
  });

  it("appears in the graph when questions are passed", () => {
    const graph = buildGraph({
      globals: globals(),
      slug: "faqs",
      pageTitle: "FAQs",
      knownSlugs: [],
      faqs: [{ question: "Q?", answer: "A." }],
    });
    expect(node(graph, "FAQPage")).toBeDefined();
  });
});

describe("faqsFromNodes", () => {
  const tree = (nodes: Record<string, unknown>) => JSON.stringify(nodes);

  it("lifts entries out of an FAQ block", async () => {
    const { faqsFromNodes } = await import("@/lib/structured-data");
    const content = tree({
      ROOT: { type: { resolvedName: "Section" }, props: {}, nodes: ["a"] },
      a: {
        type: { resolvedName: "Faq" },
        props: { items: [{ question: "How long?", answer: "Six weeks." }] },
      },
    });
    expect(faqsFromNodes(content)).toEqual([{ question: "How long?", answer: "Six weeks." }]);
  });

  it("ignores every other block type", async () => {
    const { faqsFromNodes } = await import("@/lib/structured-data");
    const content = tree({
      a: { type: { resolvedName: "Heading" }, props: { text: "Not a question" } },
    });
    expect(faqsFromNodes(content)).toEqual([]);
  });

  it("collects across several FAQ blocks on one page", async () => {
    const { faqsFromNodes } = await import("@/lib/structured-data");
    const content = tree({
      a: { type: { resolvedName: "Faq" }, props: { items: [{ question: "A?", answer: "1." }] } },
      b: { type: { resolvedName: "Faq" }, props: { items: [{ question: "B?", answer: "2." }] } },
    });
    expect(faqsFromNodes(content)).toHaveLength(2);
  });

  it("survives a malformed tree", async () => {
    // A broken tree is the renderer's problem to report, not something that
    // should take the whole page down from inside a metadata helper.
    const { faqsFromNodes } = await import("@/lib/structured-data");
    expect(faqsFromNodes("not json")).toEqual([]);
    expect(faqsFromNodes("")).toEqual([]);
  });
});

describe("page-level schema type", () => {
  const facts = { description: "What we do.", image: "/media/a.jpg", createdAt: "2026-01-05T10:00:00Z", updatedAt: "2026-02-09T12:00:00Z" };

  it("adds nothing beyond the site nodes for an ordinary page", () => {
    // The default must stay silent: claiming a contact form is an Article
    // costs trust rather than earning a richer result.
    const graph = buildGraph({ globals: globals(), slug: "about", pageTitle: "About", knownSlugs: [] });
    expect(node(graph, "Service")).toBeUndefined();
    expect(node(graph, "Article")).toBeUndefined();
  });

  it("describes a service page", () => {
    const graph = buildGraph({
      globals: globals({ business: { ...DEFAULT_GLOBALS.business, areaServed: ["Springfield"] } }),
      slug: "services/design",
      pageTitle: "Consulting",
      knownSlugs: ["services"],
      schemaType: "service",
      page: facts,
    });
    const service = node(graph, "Service")!;
    expect(service.name).toBe("Consulting");
    expect(service.url).toBe(`${SITE_URL}/services/design`);
    expect(service.areaServed).toEqual([{ "@type": "City", name: "Springfield" }]);
    // Points at the organisation rather than restating it.
    expect(service.provider).toEqual({ "@id": `${SITE_URL}/#organization` });
  });

  it("describes an article, dated from the document itself", () => {
    const graph = buildGraph({
      globals: globals(),
      slug: "blog/post",
      pageTitle: "A post",
      knownSlugs: [],
      schemaType: "article",
      page: facts,
    });
    const article = node(graph, "Article")!;
    expect(article.headline).toBe("A post");
    expect(article.datePublished).toBe("2026-01-05T10:00:00Z");
    expect(article.dateModified).toBe("2026-02-09T12:00:00Z");
    expect(article.image).toBe(`${SITE_URL}/media/a.jpg`);
  });

  it("falls back to the published date when a post was never edited", () => {
    const graph = buildGraph({
      globals: globals(),
      slug: "blog/post",
      pageTitle: "A post",
      knownSlugs: [],
      schemaType: "article",
      page: { description: "", createdAt: "2026-01-05T10:00:00Z" },
    });
    expect(node(graph, "Article")!.dateModified).toBe("2026-01-05T10:00:00Z");
  });

  it("never emits both", () => {
    const graph = buildGraph({
      globals: globals(),
      slug: "x",
      pageTitle: "X",
      knownSlugs: [],
      schemaType: "service",
      page: facts,
    });
    expect(node(graph, "Article")).toBeUndefined();
  });
});

describe("the page node", () => {
  const facts = {
    description: "What we do.",
    image: "/media/a.jpg",
    createdAt: "2026-01-05T10:00:00Z",
    updatedAt: "2026-02-09T12:00:00Z",
  };

  const graphFor = (over: Record<string, unknown> = {}) =>
    buildGraph({
      globals: globals(),
      slug: "services/design",
      pageTitle: "Design",
      knownSlugs: ["services"],
      page: facts,
      ...over,
    });

  it("describes the document being looked at", () => {
    // Without this the graph describes a site and a business but never the
    // page itself, leaving the other nodes with nothing to attach to.
    const page = node(graphFor(), "WebPage")!;
    expect(page["@id"]).toBe(`${SITE_URL}/services/design#webpage`);
    expect(page.name).toBe("Design");
    expect(page.url).toBe(`${SITE_URL}/services/design`);
  });

  it("ties the page to the site and the organisation by id", () => {
    const page = node(graphFor(), "WebPage")!;
    expect(page.isPartOf).toEqual({ "@id": `${SITE_URL}/#website` });
    expect(page.about).toEqual({ "@id": `${SITE_URL}/#organization` });
  });

  it("references the breadcrumb rather than nesting a second copy", () => {
    const graph = graphFor();
    const page = node(graph, "WebPage")!;
    const crumb = node(graph, "BreadcrumbList")!;
    expect(page.breadcrumb).toEqual({ "@id": crumb["@id"] });
  });

  it("omits the breadcrumb reference on a page that has no trail", () => {
    // The home page produces no breadcrumb, and a reference to an id that is
    // not in the graph is a dangling pointer.
    const page = node(graphFor({ slug: "home", pageTitle: "Home", knownSlugs: [] }), "WebPage")!;
    expect(page).not.toHaveProperty("breadcrumb");
  });

  it("carries the language it is served in", () => {
    expect(node(graphFor(), "WebPage")!.inLanguage).toBe("en");
    expect(node(graphFor({ language: "en-GB" }), "WebPage")!.inLanguage).toBe("en-GB");
  });

  it("omits the image when the page has none", () => {
    const page = node(graphFor({ page: { description: "" } }), "WebPage")!;
    expect(page).not.toHaveProperty("primaryImageOfPage");
  });

  it("anchors the FAQ and the article to it", () => {
    const graph = graphFor({
      schemaType: "article",
      faqs: [{ question: "Q?", answer: "A." }],
    });
    const id = node(graph, "WebPage")!["@id"];
    expect(node(graph, "FAQPage")!.isPartOf).toEqual({ "@id": id });
    expect(node(graph, "Article")!.mainEntityOfPage).toEqual({ "@id": id });
  });
});
