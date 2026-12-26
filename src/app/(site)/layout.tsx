import { headers } from "next/headers";
import { getSiteSettings } from "@/lib/payload";
import { ANALYTICS } from "@/lib/analytics";
import { Analytics } from "@/components/Analytics";
import { SiteFooter, SiteHeader } from "@/site/chrome";
import "../globals.css";

// Root layout for the public site. Payload's admin has its own
// root layout in the (payload) group; keeping them separate stops
// this stylesheet leaking into Payload's UI.

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [{ site, header, footer }, nonce] = await Promise.all([
    getSiteSettings(),
    headers().then((h) => h.get("x-nonce") ?? undefined),
  ]);

  return (
    // From the CMS rather than hardcoded: it decides how a screen reader
    // pronounces the page, and it is the one language signal that is always
    // present, so og:locale and the graph are both derived from it.
    <html lang={site.locale || "en"}>
      <body className="r3-site elementor-default elementor-kit-6">
        {/* Nonce-signed so it satisfies the strict script-src; renders nothing
            when no provider is configured. */}
        <Analytics config={ANALYTICS} nonce={nonce} />
        <a className="skip-link screen-reader-text" href="#content">Skip to content</a>
        <SiteHeader menu={header.items} cta={header.cta} logo={header.logoImage} />
        <main id="content">{children}</main>
        <SiteFooter columns={footer.columns} text={footer.text} logo={header.logoImage} />
      </body>
    </html>
  );
}
