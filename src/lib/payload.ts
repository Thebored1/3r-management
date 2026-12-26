import { cache } from "react";
import { getPayload } from "payload";
import config from "@payload-config";
import type { Page } from "@/payload-types";
import { DEFAULT_GLOBALS, type Globals, type SocialIcon } from "./globals";

// ============================================================
// Read side for the public site, via Payload's Local API — a
// direct function call in the same process, no HTTP hop.
//
// Payload's documents are mapped back to the shapes the site
// components already expect, so the rendering layer did not have
// to change when the storage did.
// ============================================================

/** Everything a search engine or a share card reads about a page. */
export interface SitePageMeta {
  title: string;
  description: string;
  /** Resolved to a URL here, so callers never handle the relation. */
  image: string;
  /**
   * The upload's own dimensions and alt text, kept rather than discarded.
   *
   * og:image:width/height let a scraper lay the card out before it has
   * fetched the image, and some never fetch it at all — a card with no
   * dimensions is the one that renders as a thin strip. og:image:alt is the
   * caption a screen reader gets when the link is shared.
   */
  imageAlt: string;
  imageWidth?: number;
  imageHeight?: number;
  canonical: string;
  ogType: "website" | "article";
  /** Which schema.org node describes this page, beyond the site-wide ones. */
  schemaType: "page" | "service" | "article";
  noindex: boolean;
  /** Page-level custom JSON-LD, as authored text. Parsed at render. */
  customSchema: string;
}

export interface SitePage {
  id: string | number;
  title: string;
  slug: string;
  meta: SitePageMeta;
  /** Craft node tree, as a JSON string for RenderTree. */
  content: string;
  /** Drives lastModified in sitemap.xml, and dateModified on an Article. */
  updatedAt: string;
  createdAt: string;
}

async function client() {
  return getPayload({ config });
}

/* ---------------- pages ---------------- */

// Reads are wrapped in React's `cache`, which dedupes them for the duration of
// one request. Without it a single page render ran five queries where two were
// needed: `generateMetadata` and the page body each fetch the same document,
// and the settings are read again by the layout. The site is force-dynamic, so
// that was every request, not just the first.


/** Maps a Payload page document to the shape the renderer expects. */
function mapPage(doc: Record<string, unknown>): SitePage {
  return {
    id: doc.id as string | number,
    title: String(doc.title ?? ""),
    slug: String(doc.slug ?? ""),
    meta: toMeta(doc.meta as RawMeta | undefined),
    content: doc.layout ? JSON.stringify(doc.layout) : "",
    updatedAt: String(doc.updatedAt ?? ""),
    createdAt: String(doc.createdAt ?? ""),
  };
}

export const getPublishedPage = cache(async function getPublishedPage(
  slug: string,
): Promise<SitePage | null> {
  const payload = await client();
  const { docs } = await payload.find({
    collection: "pages",
    // Filtered explicitly, not left to the collection's access rule: the
    // local API runs with overrideAccess: true unless told otherwise.
    where: {
      and: [{ slug: { equals: slug } }, { _status: { equals: "published" } }],
    },
    limit: 1,
    // Depth 1 so meta.image arrives as the Media document rather than an id;
    // the share card needs its URL, and a second lookup for one image would
    // be a query per page render.
    depth: 1,
    overrideAccess: false,
  });

  const doc = docs[0];
  return doc ? mapPage(doc as unknown as Record<string, unknown>) : null;
});

/**
 * The latest version of a page including an unpublished draft — for preview
 * only. Reads with `draft: true` and overrideAccess, because the /preview
 * route that turns draft mode on has already checked the visitor is an
 * authenticated editor. Never call this outside a draft-mode request.
 */
export const getDraftPage = cache(async function getDraftPage(
  slug: string,
): Promise<SitePage | null> {
  const payload = await client();
  const { docs } = await payload.find({
    collection: "pages",
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    draft: true,
    overrideAccess: true,
  });
  const doc = docs[0];
  return doc ? mapPage(doc as unknown as Record<string, unknown>) : null;
});

type RawMeta = NonNullable<Page["meta"]>;

/** Flattens the stored meta group into plain strings for the renderer. */
function toMeta(meta: RawMeta | undefined | null): SitePageMeta {
  // Depth 1 resolves this to a Media doc; a bare id means the upload was
  // deleted, in which case there is no image rather than a broken one.
  const image = typeof meta?.image === "object" && meta.image !== null ? meta.image : null;

  return {
    title: String(meta?.title ?? ""),
    description: String(meta?.description ?? ""),
    image: String(image?.url ?? ""),
    imageAlt: String(image?.alt ?? ""),
    imageWidth: image?.width ?? undefined,
    imageHeight: image?.height ?? undefined,
    canonical: String(meta?.canonical ?? ""),
    ogType: meta?.ogType === "article" ? "article" : "website",
    schemaType:
      meta?.schemaType === "service" || meta?.schemaType === "article" ? meta.schemaType : "page",
    noindex: Boolean(meta?.noindex),
    customSchema: String((meta as { customSchema?: unknown })?.customSchema ?? ""),
  };
}

/* ---------------- redirects ---------------- */

/**
 * An editor-managed redirect for a path, or null. Read-side counterpart to the
 * Redirects collection; the (site) catch-all consults it when a slug matches
 * no page, so a rename keeps its old URL working without a deploy.
 *
 * Cached per request like the page reads, so a 404 that turns out to be a
 * redirect is one extra query, not several.
 */
export const getRedirect = cache(async function getRedirect(
  from: string,
): Promise<{ to: string; permanent: boolean } | null> {
  const payload = await client();
  const { docs } = await payload.find({
    collection: "redirects",
    where: { from: { equals: from } },
    limit: 1,
    depth: 0,
    overrideAccess: false,
  });
  const doc = docs[0];
  if (!doc) return null;
  return { to: String(doc.to ?? ""), permanent: Boolean(doc.permanent) };
});

/* ---------------- query limits ---------------- */

// Both queries are bounded, because an unbounded one is how a site with a lot
// of pages takes the server down. The number is not the problem; reaching it
// silently is. A site that grows past either limit loses pages from the
// sitemap, or breadcrumbs that quietly stop linking ancestors — neither of
// which looks like a bug from the outside.
const SITEMAP_LIMIT = 1000;
const SLUG_LIMIT = 200;

function warnIfTruncated(count: number, limit: number, what: string, consequence: string): void {
  if (count < limit) return;
  console.warn(
    `[nextblocks] ${what} hit its limit of ${limit} pages — ${consequence}. ` +
      "Raise the limit in src/lib/payload.ts, or paginate.",
  );
}

/** One entry per page that belongs in sitemap.xml. */
export interface SitemapEntry {
  slug: string;
  updatedAt: string;
}

/**
 * Published pages that are not hidden from search.
 *
 * Drafts are excluded by the query and noindex pages are filtered out here:
 * listing a page in the sitemap while asking crawlers to skip it is a
 * contradiction, and Search Console reports it as an error.
 */
export async function listSitemapPages(): Promise<SitemapEntry[]> {
  const payload = await client();
  const { docs } = await payload.find({
    collection: "pages",
    where: {
      and: [{ _status: { equals: "published" } }, { "meta.noindex": { not_equals: true } }],
    },
    limit: SITEMAP_LIMIT,
    depth: 0,
    overrideAccess: false,
  });

  warnIfTruncated(docs.length, SITEMAP_LIMIT, "sitemap.xml", "pages beyond this are not listed");

  return docs.map((d) => ({
    slug: String(d.slug ?? ""),
    updatedAt: String(d.updatedAt ?? ""),
  }));
}

export async function listPageSlugs(): Promise<string[]> {
  const payload = await client();
  const { docs } = await payload.find({
    collection: "pages",
    where: { _status: { equals: "published" } },
    limit: SLUG_LIMIT,
    depth: 0,
    overrideAccess: false,
  });

  warnIfTruncated(
    docs.length,
    SLUG_LIMIT,
    "the page list",
    "breadcrumbs will stop linking ancestors that do exist",
  );

  return docs.map((d) => String(d.slug));
}

/* ---------------- globals ---------------- */

type Doc = Record<string, unknown>;

const str = (v: unknown, fallback = "") => (typeof v === "string" && v ? v : fallback);
const arr = (v: unknown): Doc[] => (Array.isArray(v) ? (v as Doc[]) : []);

export const getSiteSettings = cache(async function getSiteSettings(): Promise<Globals> {
  const payload = await client();

  let doc: Doc;
  try {
    doc = (await payload.findGlobal({ slug: "site-settings", depth: 1 })) as unknown as Doc;
  } catch {
    return DEFAULT_GLOBALS;
  }

  const site = (doc.site ?? {}) as Doc;
  const header = (doc.header ?? {}) as Doc;
  const footer = (doc.footer ?? {}) as Doc;
  const cta = (header.cta ?? {}) as Doc;

  // Upload relations arrive populated at depth 1.
  const logo = header.logoImage as Doc | string | null | undefined;
  const logoImage = logo && typeof logo === "object" ? str(logo.url) : "";
  const share = site.defaultImage as Doc | string | null | undefined;

  const business = (doc.business ?? {}) as Doc;

  return {
    site: {
      name: str(site.name, DEFAULT_GLOBALS.site.name),
      description: str(site.description, DEFAULT_GLOBALS.site.description),
      // Until one is chosen in Site Settings, links share the home page's picture.
      defaultImage: (share && typeof share === "object" ? str(share.url) : "") || "/site/share.jpg",
      // Payload arrays cannot hold bare strings, so these arrive wrapped.
      sameAs: arr(site.sameAs)
        .map((s) => str(s.url))
        .filter(Boolean),
      locale: str(site.locale, DEFAULT_GLOBALS.site.locale),
      // Stored however it was typed; normalised to a bare handle here so the
      // twitter:site tag is built in one place rather than at each use.
      twitterHandle: str(site.twitterHandle).replace(/^@+/, "").trim(),
      identifiers: arr(site.identifiers)
        .map((i) => ({ name: str(i.name), value: str(i.value) }))
        .filter((i) => i.name && i.value),
      customSchema: str(site.customSchema),
      alternateLocales: arr(site.alternateLocales)
        .map((l) => str(l.locale).trim())
        .filter(Boolean),
    },
    business: {
      enabled: business.enabled === true,
      type: str(business.type, DEFAULT_GLOBALS.business.type),
      streetAddress: str(business.streetAddress),
      locality: str(business.locality),
      region: str(business.region),
      postalCode: str(business.postalCode),
      country: str(business.country),
      telephone: str(business.telephone),
      email: str(business.email),
      priceRange: str(business.priceRange),
      latitude: str(business.latitude),
      longitude: str(business.longitude),
      openingHours: str(business.openingHours),
      areaServed: arr(business.areaServed)
        .map((a) => str(a.name))
        .filter(Boolean),
    },
    header: {
      sticky: header.sticky !== false,
      overlay: header.overlay === true,
      linkStyle: header.linkStyle === "caps" ? "caps" : "normal",
      menuStyle: header.menuStyle === "minimal" ? "minimal" : "inline",
      background: str(header.background, DEFAULT_GLOBALS.header.background),
      textColor: str(header.textColor, DEFAULT_GLOBALS.header.textColor),
      borderColor: str(header.borderColor, DEFAULT_GLOBALS.header.borderColor),
      logoImage,
      items: arr(header.items).map((i) => ({
        label: str(i.label),
        href: str(i.href, "/"),
        children: arr(i.children).map((c) => ({ label: str(c.label), href: str(c.href, "/") })),
      })),
      cta: cta.enabled
        ? {
            label: str(cta.label, "Contact"),
            href: str(cta.href, "/contact"),
            bgColor: str(cta.bgColor, "#171717"),
            textColor: str(cta.textColor, "#ffffff"),
          }
        : null,
    },
    footer: {
      background: str(footer.background, DEFAULT_GLOBALS.footer.background),
      textColor: str(footer.textColor, DEFAULT_GLOBALS.footer.textColor),
      text: str(footer.text, DEFAULT_GLOBALS.footer.text),
      columns: arr(footer.columns).map((c) => ({
        title: str(c.title),
        links: arr(c.links).map((l) => ({ label: str(l.label), href: str(l.href, "/") })),
      })),
      social: arr(footer.social).map((s) => ({
        label: str(s.label),
        href: str(s.href, "#"),
        icon: str(s.icon, "globe") as SocialIcon,
      })),
    },
  };
});
