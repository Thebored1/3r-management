import type { NextConfig } from "next";
import { withPayload } from "@payloadcms/next/withPayload";
import { supabaseHostname } from "./src/lib/supabase-host";

/**
 * Hosts the image optimiser may fetch from, as a comma-separated env value:
 *
 *   NEXT_IMAGE_HOSTS=images.example.com,cdn.example.net
 *
 * Empty by default. `hostname: "**"` would let anyone pass an arbitrary URL to
 * /_next/image and have this server fetch it — an open image proxy, useful for
 * laundering requests and burning your bandwidth. Uploads are served from this
 * origin and do not need an entry here.
 */
const imageHosts = [
  ...(process.env.NEXT_IMAGE_HOSTS ?? "").split(","),
  // Uploads served from Supabase Storage (src/lib/supabase-storage.ts).
  supabaseHostname(),
]
  .map((h) => h.trim())
  .filter(Boolean);

/**
 * Baseline response headers.
 *
 * Deliberately no `script-src`: Next injects inline bootstrap scripts, so a
 * useful script policy needs per-request nonces threaded through the document —
 * a separate piece of work, and one that breaks the admin if done carelessly.
 * `frame-ancestors` is the part that is safe to set unconditionally.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Clickjacking. Same-origin rather than DENY so Payload's live preview iframe
  // keeps working.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  // Ignored over plain HTTP, so it is safe to send in every environment.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

/**
 * NEXT_PUBLIC_SITE_URL is inlined at build time, so the build is the only
 * moment it can still be fixed — by the time a canonical is wrong in
 * production the bundle already carries the wrong origin, and every page
 * advertises http://localhost:3000 to crawlers without erroring.
 *
 * Checked only during `next build`. `next start` runs against a bundle whose
 * value was already baked in, so asserting there would fail a correct deploy
 * whose build environment set it and whose runtime environment did not.
 *
 * The phase arrives as the argument Next passes to a function-form config.
 * `process.env.NEXT_PHASE` is not it: the config module is loaded before the
 * build sets that variable, so reading it here silently never fires — which
 * is how the first version of this guard passed a build it should have
 * stopped.
 *
 * Set it to http://localhost:3000 deliberately to build the site locally —
 * `.env.example` does exactly that, which is what makes `npm run seo:audit`
 * against a local production build work.
 */
function assertSiteUrl(phase: string): void {
  if (phase !== "phase-production-build") return;
  if (process.env.NEXT_PUBLIC_SITE_URL?.trim()) return;

  throw new Error(
    "NEXT_PUBLIC_SITE_URL must be set to build. Canonicals and og:image have to be " +
      "absolute, and without it every page would ship http://localhost:3000. Set it to " +
      "the public origin, or to http://localhost:3000 if this build is for local testing.",
  );
}

/** Addresses the original WordPress site forwarded and visitors still used. */
const oldAddresses = [
  { source: "/integrated-waste-management", destination: "/integrated-waste-management-solutions", permanent: true },
  { source: "/bio-cng-plant", destination: "/bio-cng-plant-solutions-in-india", permanent: true },
];

const nextConfig: NextConfig = {
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ protocol: "https" as const, hostname })),
  },
  async redirects() {
    return oldAddresses;
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

// Function form so Next hands us the phase — see assertSiteUrl.
export default function config(phase: string): NextConfig {
  assertSiteUrl(phase);
  return withPayload(nextConfig);
}
