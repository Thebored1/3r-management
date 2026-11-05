import Link from "next/link";
import { headers } from "next/headers";
import { Globe, Mail, AtSign, Link as LinkIcon, Send, Rss } from "lucide-react";
import { getSiteSettings } from "@/lib/payload";
import type { SocialIcon } from "@/lib/globals";
import { ANALYTICS } from "@/lib/analytics";
import { Analytics } from "@/components/Analytics";
import SiteHeader from "@/components/SiteHeader";
import "../globals.css";

// Root layout for the public site. Payload's admin has its own
// root layout in the (payload) group; keeping them separate stops
// this stylesheet leaking into Payload's UI.

export const dynamic = "force-dynamic";

const SOCIAL_ICON_MAP: Record<SocialIcon, React.ComponentType<{ size?: number }>> = {
  globe: Globe,
  mail: Mail,
  at: AtSign,
  link: LinkIcon,
  send: Send,
  rss: Rss,
};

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
    <body className="font-sans antialiased">
    {/* Nonce-signed so it satisfies the strict script-src; renders nothing
        when no provider is configured. */}
    <Analytics config={ANALYTICS} nonce={nonce} />
    <div className="flex min-h-screen flex-col">
      <SiteHeader site={site} header={header} />

      <main className="flex-1">{children}</main>

      <footer style={{ background: footer.background, color: footer.textColor }}>
        <div className="mx-auto max-w-[1100px] px-6 py-12">
          {footer.columns.length > 0 && (
            <div className="mb-10 grid grid-cols-2 gap-8 md:grid-cols-4">
              {footer.columns.map((col, i) => (
                <div key={i}>
                  <div className="mb-3 text-[12px] font-semibold uppercase tracking-wider opacity-60">
                    {col.title}
                  </div>
                  <ul className="space-y-2">
                    {col.links.map((link, j) => (
                      <li key={j}>
                        <Link href={link.href} className="text-[14px] opacity-80 hover:opacity-100">
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <div
            className="flex flex-wrap items-center justify-between gap-4 pt-6 text-[13px]"
            style={{ borderTop: footer.columns.length > 0 ? "1px solid rgba(128,128,128,0.2)" : "none" }}
          >
            <span className="opacity-80">{footer.text}</span>

            <div className="flex items-center gap-3">
              {footer.social.map((s, i) => {
                const Icon = SOCIAL_ICON_MAP[s.icon] ?? Globe;
                return (
                  <a
                    key={i}
                    href={s.href}
                    aria-label={s.label}
                    title={s.label}
                    target="_blank"
                    rel="noreferrer"
                    className="opacity-60 transition-opacity hover:opacity-100"
                  >
                    <Icon size={17} />
                  </a>
                );
              })}
              <Link href="/admin" className="opacity-60 hover:opacity-100">
                Admin
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
    </body>
    </html>
  );
}
