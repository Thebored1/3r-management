import { SITE_URL, absoluteUrl, pageUrl } from "./site-url";
import type { Globals } from "./globals";

// ============================================================
// JSON-LD.
//
// One @graph per page rather than several loose scripts, with
// stable @id anchors so the nodes reference each other instead
// of repeating themselves - a Service can point at
// "#organization" and Google resolves it.
//
// Everything is driven by CMS values. A field left blank is
// omitted rather than emitted empty: incomplete structured data
// is treated as a quality signal, and an empty address is worse
// than no address.
// ============================================================

type Json = Record<string, unknown>;

/** Drops keys that are empty, so blank CMS fields never reach the output. */
function compact(input: Json): Json {
  const out: Json = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

export const WEBSITE_ID = `${SITE_URL}/#website`;
export const ORGANISATION_ID = `${SITE_URL}/#organization`;
export const BUSINESS_ID = `${SITE_URL}/#localbusiness`;

export function websiteNode(site: Globals["site"]): Json {
  return compact({
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: site.name,
    description: site.description,
    publisher: { "@id": ORGANISATION_ID },
  });
}

export function organisationNode(site: Globals["site"], logo?: string): Json {
  // Registration numbers as PropertyValue, dropping any entry missing either
  // half — a name with no value, or a value with no name, describes nothing.
  const identifier = (site.identifiers ?? [])
    .filter((id) => id?.name?.trim() && id?.value?.trim())
    .map((id) => ({ "@type": "PropertyValue", name: id.name.trim(), value: id.value.trim() }));

  return compact({
    "@type": "Organization",
    "@id": ORGANISATION_ID,
    name: site.name,
    url: `${SITE_URL}/`,
    description: site.description,
    logo: absoluteUrl(logo),
    // How Google ties this site to the same entity's social profiles.
    sameAs: site.sameAs,
    identifier,
  });
}

/**
 * Parses authored JSON-LD into a list of graph nodes.
 *
 * The escape hatch for anything the structured fields do not cover. Accepts a
 * single object or an array of them, and keeps only plain objects: a string or
 * a number is not a schema.org node, and letting one through would emit
 * malformed structured data that fails validation for the whole page. Invalid
 * JSON yields nothing rather than throwing — a typo in an advanced field must
 * not take the page down.
 *
 * This is admin-authored, not agent-authored, so it is trusted to say what it
 * means; the guard here is against mistakes, not attacks. It is still emitted
 * through JSON.stringify into a nonce'd script, so it cannot inject markup.
 */
export function parseCustomNodes(raw: string | undefined | null): Json[] {
  if (!raw || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  return list.filter(
    (n): n is Json => typeof n === "object" && n !== null && !Array.isArray(n),
  );
}

export function localBusinessNode(business: Globals["business"], site: Globals["site"]): Json | null {
  if (!business.enabled) return null;

  const address = compact({
    "@type": "PostalAddress",
    streetAddress: business.streetAddress,
    addressLocality: business.locality,
    addressRegion: business.region,
    postalCode: business.postalCode,
    addressCountry: business.country,
  });

  // Coordinates are only meaningful as a pair.
  const geo =
    business.latitude && business.longitude
      ? {
          "@type": "GeoCoordinates",
          latitude: business.latitude,
          longitude: business.longitude,
        }
      : undefined;

  return compact({
    "@type": business.type || "LocalBusiness",
    "@id": BUSINESS_ID,
    name: site.name,
    url: `${SITE_URL}/`,
    description: site.description,
    parentOrganization: { "@id": ORGANISATION_ID },
    // Only emit an address node if it holds more than its own @type.
    address: Object.keys(address).length > 1 ? address : undefined,
    geo,
    telephone: business.telephone,
    email: business.email,
    priceRange: business.priceRange,
    openingHours: business.openingHours,
    areaServed: business.areaServed.map((name) => ({ "@type": "City", name })),
  });
}

/**
 * Breadcrumbs for a nested slug: "services/design" becomes
 * Home > Services > Design.
 *
 * Ancestors are only linked when a published page actually exists at that
 * path. A breadcrumb pointing at a 404 is worse than a shorter trail, and
 * "services" existing as a section does not mean /services is a page.
 */
/** One crumb: a display name, the page slug it points at, and whether it is
 * the current page (which renders as text, not a link). */
export interface Crumb {
  name: string;
  slug: string;
  isLast: boolean;
}

/**
 * The breadcrumb trail for a slug — Home, every existing ancestor, then the
 * current page. Shared by the BreadcrumbList JSON-LD (breadcrumbNode) and the
 * visible <Breadcrumbs> component, so the two can never disagree. Empty for the
 * home page, or where the trail would be just "Home".
 */
export function breadcrumbTrail(
  slug: string,
  pageTitle: string,
  knownSlugs: readonly string[],
  homeName = "Home",
): Crumb[] {
  const clean = String(slug ?? "").replace(/^\/+|\/+$/g, "");
  if (!clean || clean === "home") return [];

  const known = new Set(knownSlugs);
  const segments = clean.split("/");
  const trail: Crumb[] = [{ name: homeName, slug: "home", isLast: false }];

  segments.forEach((segment, index) => {
    const path = segments.slice(0, index + 1).join("/");
    const isLast = index === segments.length - 1;
    if (!isLast && !known.has(path)) return;
    trail.push({ name: isLast ? pageTitle : titleFromSlug(segment), slug: path, isLast });
  });

  // A trail of just "Home" is noise.
  return trail.length > 1 ? trail : [];
}

export function breadcrumbNode(
  slug: string,
  pageTitle: string,
  knownSlugs: readonly string[],
  homeName = "Home",
): Json | null {
  const trail = breadcrumbTrail(slug, pageTitle, knownSlugs, homeName);
  if (trail.length === 0) return null;

  const clean = String(slug ?? "").replace(/^\/+|\/+$/g, "");
  return {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl(clean)}#breadcrumb`,
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: pageUrl(crumb.slug),
    })),
  };
}

/** "modular-kitchen" -> "Modular Kitchen", for an ancestor with no page of its own. */
export function titleFromSlug(segment: string): string {
  return segment
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Stable id for the page node, so other nodes can point at it. */
export function webPageId(slug: string): string {
  return `${pageUrl(slug)}#webpage`;
}

/**
 * The page itself, as an entity.
 *
 * Without this the graph describes a site and a business but never the
 * document being looked at, so Service, Article and FAQPage float with
 * nothing to attach to. It is the node the others hang off: `isPartOf` ties
 * the page to the site, and the breadcrumb, FAQ and Article nodes reference
 * it back rather than restating the same facts.
 */
export function webPageNode(
  page: PageFacts,
  breadcrumb: Json | null,
  language: string,
): Json {
  return compact({
    "@type": "WebPage",
    "@id": webPageId(page.slug),
    url: pageUrl(page.slug),
    name: page.title,
    description: page.description,
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORGANISATION_ID },
    primaryImageOfPage: page.image ? { "@type": "ImageObject", url: absoluteUrl(page.image) } : undefined,
    breadcrumb: breadcrumb ? { "@id": breadcrumb["@id"] } : undefined,
    datePublished: page.createdAt,
    dateModified: page.updatedAt || page.createdAt,
    inLanguage: language,
  });
}

/** A question and answer pair lifted from page content. */
export interface FaqEntry {
  question: string;
  answer: string;
}

/**
 * FAQPage schema.
 *
 * Built from the questions already rendered on the page, never maintained
 * separately: schema that disagrees with what a visitor sees is the specific
 * thing Google penalises, and a second copy would drift the first time
 * somebody edits one of them.
 */
export function faqNode(entries: readonly FaqEntry[], slug: string): Json | null {
  const usable = entries.filter((e) => e.question?.trim() && e.answer?.trim());
  if (!usable.length) return null;

  return {
    "@type": "FAQPage",
    "@id": `${pageUrl(slug)}#faq`,
    isPartOf: { "@id": webPageId(slug) },
    mainEntity: usable.map((entry) => ({
      "@type": "Question",
      name: entry.question.trim(),
      acceptedAnswer: { "@type": "Answer", text: entry.answer.trim() },
    })),
  };
}

/** What the page is claiming to be, beyond the site-wide nodes. */
export interface PageFacts {
  slug: string;
  title: string;
  description: string;
  image?: string;
  updatedAt?: string;
  createdAt?: string;
}

/**
 * Service, for a page describing something the business offers.
 *
 * provider points at the organisation by id rather than restating it, and
 * areaServed is reused from the business details so the two cannot disagree
 * about where the work is done.
 */
export function serviceNode(page: PageFacts, business: Globals["business"]): Json {
  return compact({
    "@type": "Service",
    "@id": `${pageUrl(page.slug)}#service`,
    name: page.title,
    description: page.description,
    url: pageUrl(page.slug),
    image: absoluteUrl(page.image),
    provider: { "@id": ORGANISATION_ID },
    areaServed: business.areaServed.map((name) => ({ "@type": "City", name })),
  });
}

/**
 * Article, for a post.
 *
 * Dates come from the document's own timestamps rather than a field an
 * editor maintains: a dateModified that disagrees with the page is worse
 * than none, and nobody remembers to update one by hand.
 */
export function articleNode(page: PageFacts): Json {
  return compact({
    "@type": "Article",
    "@id": `${pageUrl(page.slug)}#article`,
    headline: page.title,
    description: page.description,
    url: pageUrl(page.slug),
    image: absoluteUrl(page.image),
    datePublished: page.createdAt,
    dateModified: page.updatedAt || page.createdAt,
    author: { "@id": ORGANISATION_ID },
    publisher: { "@id": ORGANISATION_ID },
    // Which document this article is the main content of — the link that
    // stops the Article being a claim floating free of the page it is on.
    mainEntityOfPage: { "@id": webPageId(page.slug) },
  });
}

/**
 * Pulls FAQ entries out of a saved Craft node tree.
 *
 * Read from the same props the page renders, so the schema and the visible
 * questions cannot disagree - if an editor changes an answer, the answer
 * given to Google changes with it, because there is only one copy.
 */
export function faqsFromNodes(content: string): FaqEntry[] {
  if (!content) return [];

  let nodes: Record<string, { type?: { resolvedName?: string }; props?: Record<string, unknown> }>;
  try {
    nodes = JSON.parse(content);
  } catch {
    // A malformed tree is the renderer's problem to report, not the sitemap's.
    return [];
  }

  const out: FaqEntry[] = [];
  for (const node of Object.values(nodes ?? {})) {
    if (!["Faq", "RAccordion"].includes(node?.type?.resolvedName ?? "")) continue;
    const items = node.props?.items;
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      const entry = item as { question?: unknown; answer?: unknown };
      out.push({
        question: String(entry?.question ?? ""),
        answer: String(entry?.answer ?? ""),
      });
    }
  }
  return out;
}

export interface GraphInput {
  globals: Globals;
  slug: string;
  pageTitle: string;
  knownSlugs: readonly string[];
  faqs?: readonly FaqEntry[];
  /** "page" adds nothing beyond the site-wide nodes. */
  schemaType?: "page" | "service" | "article";
  page?: Omit<PageFacts, "slug" | "title">;
  /** BCP 47 tag, matching the `lang` attribute the document is served with. */
  language?: string;
  /**
   * Page-level custom JSON-LD, as authored text. Merged into the @graph after
   * the site-wide custom nodes, so a page can add or specialise a node the
   * structured fields do not cover. Invalid JSON is dropped.
   */
  customSchema?: string;
}

/** The complete graph for one page. */
export function buildGraph({
  globals,
  slug,
  pageTitle,
  knownSlugs,
  faqs = [],
  schemaType = "page",
  page = { description: "" },
  language = "en",
  customSchema,
}: GraphInput): Json {
  const facts: PageFacts = { ...page, slug, title: pageTitle };

  // Built first so the page node can reference it by id rather than nesting a
  // second copy of the same trail.
  const breadcrumb = breadcrumbNode(slug, pageTitle, knownSlugs);

  const nodes: (Json | null)[] = [
    websiteNode(globals.site),
    organisationNode(globals.site, globals.header.logoImage || globals.site.defaultImage),
    localBusinessNode(globals.business, globals.site),
    webPageNode(facts, breadcrumb, language),
    breadcrumb,
    faqNode(faqs, slug),
    schemaType === "service" ? serviceNode(facts, globals.business) : null,
    schemaType === "article" ? articleNode(facts) : null,
  ];

  // Custom nodes last, so an advanced author can rely on the generated ones
  // already being present to point at. Site-wide first, then this page's.
  const custom = [
    ...parseCustomNodes(globals.site.customSchema),
    ...parseCustomNodes(customSchema),
  ];

  return {
    "@context": "https://schema.org",
    "@graph": [...nodes.filter((node): node is Json => node !== null), ...custom],
  };
}
