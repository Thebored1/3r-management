import type { Metadata } from "next";
import { SITE_URL, absoluteUrl, pageUrl } from "./site-url";
import type { SitePage } from "./payload";

// ============================================================
// Turning stored SEO fields into the tags a crawler reads.
//
// Kept as a pure function over plain values rather than
// something that fetches: every rule here is a fallback chain,
// and fallback chains are what break quietly. This way each one
// is a test, rather than something you find out about when a
// link looks wrong in WhatsApp.
// ============================================================

export interface SiteDefaults {
  name: string;
  description: string;
  /** Used for any page that does not set its own share image. */
  defaultImage?: string;
  /** BCP 47 tag. og:locale wants underscores (en_GB), the lang attribute a hyphen. */
  locale?: string;
  /** Bare handle, no leading @. */
  twitterHandle?: string;
  /**
   * Whether this deployment may be indexed at all. Defaults to true when
   * unset, so a caller that does not care keeps the old behaviour; a preview
   * or staging deploy passes false and every page goes out noindex regardless
   * of its own setting. See lib/indexable.ts.
   */
  indexable?: boolean;
  /**
   * Extra BCP 47 tags to advertise via hreflang (regional variants of the same
   * content). Empty/unset emits no language alternates — the default.
   */
  alternateLocales?: string[];
}

/**
 * hreflang alternates for a page, as Next's `alternates.languages` map.
 *
 * Opt-in: nothing is emitted unless alternate locales are configured, so a
 * single-locale site stays clean. When they are, every tag — the primary
 * locale, each alternate, and x-default — points at the same canonical URL,
 * because this is one page served to several regional variants of a language,
 * not translated content living at different URLs. Returns undefined when
 * there is nothing worth emitting.
 */
export function buildLanguageAlternates(
  canonical: string,
  primaryLocale: string | undefined,
  alternates: string[] | undefined,
): Record<string, string> | undefined {
  const extra = (alternates ?? []).map((l) => l.trim()).filter(Boolean);
  if (extra.length === 0) return undefined;
  const all = [...new Set([primaryLocale?.trim(), ...extra].filter(Boolean) as string[])];
  return Object.fromEntries([...all.map((l) => [l, canonical]), ["x-default", canonical]]);
}

/**
 * BCP 47 to the `language_TERRITORY` form Open Graph specifies: `en-GB`
 * becomes `en_GB`.
 *
 * A bare language yields nothing. The tag has no valid region-less form, and
 * the alternative is inventing one — `en` would have to become `en_US`, which
 * is a straightforwardly wrong claim about a site written in British English.
 * No tag at all just means a scraper falls back to the `lang` attribute,
 * which is correct and always present.
 */
export function ogLocale(locale: string): string | undefined {
  const [lang, region] = locale.trim().replace(/_/g, "-").split("-");
  if (!lang || !region) return undefined;
  return `${lang.toLowerCase()}_${region.toUpperCase()}`;
}

/** The page fields this needs. Narrower than SitePage so tests stay readable. */
export type MetadataPage = Pick<SitePage, "title" | "slug" | "meta">;

/**
 * Page title as shown in a browser tab and a search result.
 *
 * An explicit meta title wins outright - it is set precisely when the page
 * title is the wrong thing to show. Otherwise the site name is appended,
 * except where the page is already named after the site, which would
 * otherwise read "Studio - Studio".
 */
export function buildTitle(page: MetadataPage, site: SiteDefaults): string {
  const explicit = page.meta.title.trim();
  if (explicit) return explicit;

  const title = page.title.trim();
  const siteName = site.name.trim();
  if (!siteName) return title;
  if (title.toLowerCase() === siteName.toLowerCase()) return title;
  return `${title} — ${siteName}`;
}

export function buildMetadata(page: MetadataPage, site: SiteDefaults): Metadata {
  const title = buildTitle(page, site);
  const description = page.meta.description.trim() || site.description.trim();

  // A page's own canonical wins; otherwise the page's own URL is the
  // canonical one, which is correct for everything except a duplicate.
  const canonical = page.meta.canonical.trim() || pageUrl(page.slug);

  // Share images must be absolute: a crawler fetching og:image has no page
  // context to resolve a relative path against, so it drops it silently.
  const usingOwnImage = Boolean(page.meta.image);
  const image = absoluteUrl(page.meta.image || site.defaultImage);

  // Dimensions and alt belong to the page's own upload. Falling back to the
  // site default means falling back to a different picture, so its numbers
  // would describe the wrong one — worse than sending none.
  const imageMeta = image
    ? {
        url: image,
        ...(usingOwnImage && page.meta.imageWidth && page.meta.imageHeight
          ? { width: page.meta.imageWidth, height: page.meta.imageHeight }
          : {}),
        // The share card's caption for anyone using a screen reader. The
        // title is a fair description of the image when nothing better was
        // written, and beats no alt at all.
        alt: (usingOwnImage && page.meta.imageAlt) || title,
      }
    : undefined;

  return {
    // Lets Next resolve any relative URL in the metadata against the real
    // origin rather than guessing.
    metadataBase: new URL(SITE_URL),
    title,
    description: description || undefined,
    alternates: {
      canonical,
      ...(() => {
        const languages = buildLanguageAlternates(canonical, site.locale, site.alternateLocales);
        return languages ? { languages } : {};
      })(),
    },
    // A whole-environment block wins over the page's own setting and drops
    // follow too: on a staging deploy there is nothing worth crawling onward
    // to, and the point is to keep every URL of it out. A page's own noindex
    // is narrower — the page leaves the index, but its links should keep
    // passing value to pages that are still in it.
    robots:
      site.indexable === false
        ? { index: false, follow: false }
        : page.meta.noindex
          ? { index: false, follow: true }
          : { index: true, follow: true },
    openGraph: {
      title,
      description: description || undefined,
      url: canonical,
      siteName: site.name || undefined,
      type: page.meta.ogType === "article" ? "article" : "website",
      locale: ogLocale(site.locale ?? ""),
      ...(imageMeta ? { images: [imageMeta] } : {}),
    },
    twitter: {
      // The large card is the one worth having; the summary card is a
      // thumbnail most people scroll past.
      card: image ? "summary_large_image" : "summary",
      title,
      description: description || undefined,
      // Both point at the site's own account: this is a CMS with one
      // publisher, not a platform where a post has an author separate from
      // the site it sits on. Claiming otherwise would need a per-page field.
      ...(site.twitterHandle
        ? { site: `@${site.twitterHandle}`, creator: `@${site.twitterHandle}` }
        : {}),
      ...(imageMeta ? { images: [imageMeta] } : {}),
    },
  };
}
