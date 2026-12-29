// ============================================================
// Analytics, configured by environment rather than the CMS.
//
// The awkward part of analytics under this repo's strict CSP is
// not the script tag — it is that a beacon goes to a third-party
// host, and connect-src is 'self'. So the provider's hosts have
// to be allowlisted in the CSP, which is built in middleware
// (src/proxy.ts) *before* the page renders. Middleware cannot
// read a Payload global cheaply on every request, and must reach
// the same answer the layout does, so the one source both can
// reach is the environment.
//
//   NEXT_PUBLIC_ANALYTICS_PROVIDER = ga4 | plausible | gtm
//   NEXT_PUBLIC_ANALYTICS_ID       = the measurement/site id
//
// NEXT_PUBLIC_ so the value is inlined for both the Edge
// middleware and the server component that emits the script.
// ============================================================

export type AnalyticsProvider = "none" | "ga4" | "plausible" | "gtm";

export interface AnalyticsConfig {
  provider: AnalyticsProvider;
  /** GA4 measurement id (G-…), GTM container id (GTM-…), or a Plausible domain. */
  id: string;
}

/** The hosts a provider needs, split by the CSP directive each belongs in. */
export interface AnalyticsCsp {
  script: string[];
  connect: string[];
  img: string[];
}

const PROVIDERS: readonly AnalyticsProvider[] = ["ga4", "plausible", "gtm"];

/**
 * Reads the config, returning `none` for anything unset or unrecognised — a
 * typo in the provider disables analytics rather than emitting a broken
 * script, and an empty id does the same, because a script with no id loads and
 * measures nothing while still widening the CSP.
 */
export function analyticsFromEnv(env: {
  provider?: string;
  id?: string;
}): AnalyticsConfig {
  const provider = (env.provider ?? "").trim().toLowerCase();
  const id = (env.id ?? "").trim();
  if (!id || !PROVIDERS.includes(provider as AnalyticsProvider)) {
    return { provider: "none", id: "" };
  }
  return { provider: provider as AnalyticsProvider, id };
}

/**
 * The CSP additions a provider needs. Empty for `none`, so the strict default
 * policy is untouched unless analytics is actually configured — the whole
 * point of allowlisting per-provider rather than opening the CSP up for a
 * feature that might not be in use.
 */
export function analyticsCsp(config: AnalyticsConfig): AnalyticsCsp {
  switch (config.provider) {
    case "ga4":
      return {
        // gtag.js is loaded from googletagmanager; strict-dynamic then trusts
        // whatever it loads, but the initial <script src> still needs its host.
        script: ["https://www.googletagmanager.com"],
        // Where the measurement beacons actually go — the part connect-src
        // 'self' would silently drop.
        connect: [
          "https://www.google-analytics.com",
          "https://*.google-analytics.com",
          "https://analytics.google.com",
          "https://*.analytics.google.com",
          "https://www.googletagmanager.com",
        ],
        img: ["https://www.google-analytics.com", "https://*.google-analytics.com"],
      };
    case "gtm":
      return {
        script: ["https://www.googletagmanager.com"],
        connect: [
          "https://www.googletagmanager.com",
          "https://www.google-analytics.com",
          "https://*.google-analytics.com",
          // A GA4 tag inside the container beacons here too; the wildcard
          // does not match the bare host.
          "https://analytics.google.com",
          "https://*.analytics.google.com",
        ],
        img: [
          "https://www.googletagmanager.com",
          "https://www.google-analytics.com",
          "https://*.google-analytics.com",
        ],
      };
    case "plausible":
      return {
        script: ["https://plausible.io"],
        connect: ["https://plausible.io"],
        img: [],
      };
    default:
      return { script: [], connect: [], img: [] };
  }
}

/** Resolved once from the environment for the running deployment. */
export const ANALYTICS = analyticsFromEnv({
  provider: process.env.NEXT_PUBLIC_ANALYTICS_PROVIDER,
  id: process.env.NEXT_PUBLIC_ANALYTICS_ID,
});
