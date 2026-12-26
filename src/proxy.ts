import { NextResponse, type NextRequest } from "next/server";
import { ANALYTICS, analyticsCsp } from "@/lib/analytics";
import { supabaseHostname } from "@/lib/supabase-host";
import { SITE_URL } from "@/lib/site-url";

/**
 * Nonce-based Content-Security-Policy for the public site.
 *
 * A nonce is minted per request, so a page carrying one cannot be statically
 * rendered — Next bakes static HTML at build time, when there is no request to
 * mint from. That is usually the awkward trade in adopting this. Here there is
 * none to make: the site is a single `force-dynamic` catch-all route, so every
 * page is server-rendered already.
 *
 * `/admin` and `/api` are excluded. The admin is Payload's own application,
 * behind a login, and a strict policy there risks breaking the editor without
 * doing anything about stored XSS, which is a public-site concern.
 *
 * Why style-src still allows 'unsafe-inline'
 * ------------------------------------------
 * A nonce cannot authorise a `style="…"` attribute, only a <style> element,
 * and the block views set inline style attributes throughout — that is how the
 * canvas expresses colour, spacing and layout. Dropping 'unsafe-inline' would
 * blank every page the editor produces. Script execution is what stored XSS
 * needs, and script-src is strict.
 *
 * This is defence in depth. The rich-text sanitiser is the primary control.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  // Third-party analytics hosts, if a provider is configured. Empty otherwise,
  // so the strict default policy is untouched for a site that runs none. Under
  // strict-dynamic the nonce'd loader could fetch its own chunks regardless,
  // but the beacon host has to be named in connect-src or the measurement is
  // silently dropped — which is the whole reason this is threaded through.
  const a = analyticsCsp(ANALYTICS);
  const join = (base: string, extra: string[]) => (extra.length ? `${base} ${extra.join(" ")}` : base);

  const csp = [
    "default-src 'self'",
    // 'strict-dynamic' lets Next's bootstrap pull in the rest of its chunks,
    // so the bundle graph does not have to be enumerated here.
    // React uses eval in development to rebuild server stacks in the browser.
    join(
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
      a.script,
    ),
    "style-src 'self' 'unsafe-inline'",
    // Uploads served from Supabase Storage, when configured.
    join("img-src 'self' blob: data:", [...(supabaseHostname() ? [`https://${supabaseHostname()}`] : []), ...a.img]),
    "font-src 'self'",
    join("connect-src 'self'" + (isDev ? " ws: wss:" : ""), a.connect),
    // The Map block embeds Google Maps.
    "frame-src 'self' https://maps.google.com https://www.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    // Only on an https site: Safari applies it to http://localhost too, which
    // would block every stylesheet and script of a local production build.
    ...(SITE_URL.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  // Next reads the nonce back out of this request header and stamps it onto
  // the framework and page scripts it emits.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except:
     * - admin (Payload's own app, see above)
     * - api (no documents to protect)
     * - _next/static, _next/image, and the icon routes (static assets —
     *   nothing to protect, and no reason to mint a nonce for a picture)
     * Prefetches are skipped too: they fetch data, not a document.
     */
    {
      source: "/((?!admin|api|_next/static|_next/image|favicon.ico|icon.png|apple-icon).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
