import type { MetadataRoute } from "next";
import { listSitemapPages } from "@/lib/payload";
import { pageUrl } from "@/lib/site-url";

// Pages are edited in the CMS, so the sitemap has to reflect the database at
// request time rather than whatever existed at build time.
export const dynamic = "force-dynamic";

/**
 * sitemap.xml
 *
 * Drafts and noindex pages are excluded by the query behind this: a sitemap
 * that lists a page the same site asks crawlers to skip is a contradiction,
 * and Search Console reports it as one.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = await listSitemapPages();

  return pages.map((page) => ({
    url: pageUrl(page.slug),
    // Real edit times, so a crawler can tell what actually changed instead of
    // being told the whole site changed on every deploy.
    lastModified: page.updatedAt ? new Date(page.updatedAt) : undefined,
    // The home page is the one worth weighting differently; beyond that,
    // priority is guesswork search engines largely ignore.
    priority: page.slug === "home" ? 1 : 0.7,
  }));
}
