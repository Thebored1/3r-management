// ============================================================
// Whether this deployment should be indexed at all.
//
// A staging or preview deploy served at a public URL is the
// classic way a half-finished site — or a second copy of the
// real one — ends up in Google, and getting it back out is slow.
// So indexing is decided once here, per environment, and read by
// both robots.txt and every page's metadata. The default is not
// to index: a deploy has to prove it is the real site, rather
// than prove it is not.
//
// Env-only on purpose. robots.txt and the page metadata are the
// two places this is read, and one of them (robots) runs before
// any request context exists — so it cannot come from the CMS,
// and a single source that both can reach has to be the
// environment.
// ============================================================

export interface IndexingEnv {
  /** Explicit override. "true"/"1" forces indexing on, "false"/"0" off. */
  allow?: string;
  /** The public origin the build was given (NEXT_PUBLIC_SITE_URL). */
  siteUrl?: string;
  /** Vercel sets this to "production" | "preview" | "development". */
  vercelEnv?: string;
}

/**
 * Pure decision, so it is a test rather than something discovered when a
 * preview URL turns up in a search result.
 *
 * Order matters. An explicit flag wins over every heuristic below, because it
 * is the escape hatch for a setup none of them anticipated — a production site
 * on a host that is not Vercel and serves from a bare domain, or a staging
 * site somebody deliberately wants indexed.
 */
export function siteIsIndexable(env: IndexingEnv): boolean {
  const flag = env.allow?.trim().toLowerCase();
  if (flag === "true" || flag === "1") return true;
  if (flag === "false" || flag === "0") return false;

  // Localhost is never the real site. A production build pointed at localhost
  // is a local test build (see .env.example), which must not advertise itself
  // even if it is briefly reachable.
  const url = (env.siteUrl ?? "").trim().toLowerCase();
  if (!url || url.includes("localhost") || url.includes("127.0.0.1")) return false;

  // A Vercel preview deploy has a real, public URL and would otherwise be
  // crawled like production. Only "production" is the live site.
  if (env.vercelEnv && env.vercelEnv !== "production") return false;

  return true;
}

/** Resolved once from the environment for the running deployment. */
export const SITE_INDEXABLE = siteIsIndexable({
  allow: process.env.NEXT_PUBLIC_ALLOW_INDEXING,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  vercelEnv: process.env.VERCEL_ENV,
});
