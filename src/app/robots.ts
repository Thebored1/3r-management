import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";
import { SITE_INDEXABLE } from "@/lib/indexable";

/**
 * robots.txt
 *
 * Disallowing /admin and /api is housekeeping rather than security - both are
 * behind auth, and robots.txt is a request that only well-behaved crawlers
 * honour. The point is to keep login screens and JSON endpoints out of search
 * results, not to hide them.
 */
export default function robots(): MetadataRoute.Robots {
  // A non-production deploy (preview, staging, a localhost production build)
  // asks every crawler to stay out entirely. Paired with the noindex tag
  // buildMetadata emits in the same case — robots.txt is a request a crawler
  // may ignore, the tag is what it reads once it has the page anyway.
  if (!SITE_INDEXABLE) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api"],
    },
    // Absolute by definition: this line is read by crawlers that have no
    // context for a relative path.
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
