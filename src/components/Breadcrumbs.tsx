import Link from "next/link";
import { breadcrumbTrail } from "@/lib/structured-data";
import { pagePath } from "@/lib/site-url";

// ============================================================
// Visible breadcrumb trail — crawlable ancestor links in the page body.
//
// SEO value: internal links are how deep pages get discovered and how ranking
// authority flows to them. The starter already emits BreadcrumbList JSON-LD,
// but structured data alone gives a crawler no <a> to follow. This renders the
// same trail as real anchors.
//
// It is driven by the SAME breadcrumbTrail() the JSON-LD uses, so the markup
// and the structured data can never drift. Renders nothing on the home page,
// or where the trail would be just "Home".
//
// Mounted once, at the top of the page content, in SitePage
// (src/app/(site)/[[...slug]]/page.tsx). To move it (e.g. below the hero) or
// remove it, change that one line.
// ============================================================

export function Breadcrumbs({
  slug,
  pageTitle,
  knownSlugs,
  homeName = "Home",
}: {
  slug: string;
  pageTitle: string;
  knownSlugs: readonly string[];
  homeName?: string;
}) {
  const trail = breadcrumbTrail(slug, pageTitle, knownSlugs, homeName);
  if (trail.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="mx-auto max-w-5xl px-6 py-3 text-[13px] text-neutral-500"
    >
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((crumb, index) => (
          <li key={crumb.slug} className="flex items-center gap-1.5">
            {index > 0 && (
              <span aria-hidden="true" className="text-neutral-300">
                /
              </span>
            )}
            {crumb.isLast ? (
              <span aria-current="page" className="text-neutral-700">
                {crumb.name}
              </span>
            ) : (
              <Link
                href={pagePath(crumb.slug)}
                className="hover:text-neutral-900 hover:underline"
              >
                {crumb.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
