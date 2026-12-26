// ============================================================
// Client-safe globals model.
//
// Kept free of server-only imports on purpose: this module is
// reached from client components, so anything it pulls in ends
// up in the browser bundle. The reads that touch Payload live in
// lib/payload.ts, which must never be imported from here.
// ============================================================

export interface NavItem {
  label: string;
  href: string;
  /**
   * One level of sub-links, shown as a dropdown under this item. One level
   * only, on purpose: a marketing header that needs more than that wants an
   * information architecture, not a deeper menu.
   */
  children?: NavItem[];
}

export interface FooterColumn {
  title: string;
  links: NavItem[];
}

/** Icon keys are generic on purpose — lucide dropped brand marks. */
export const SOCIAL_ICONS = ["globe", "mail", "at", "link", "send", "rss"] as const;
export type SocialIcon = (typeof SOCIAL_ICONS)[number];

export interface SocialLink {
  label: string;
  href: string;
  icon: SocialIcon;
}

export interface Header {
  sticky: boolean;
  /**
   * Sit over the page rather than above it: fixed position and a
   * transparent bar, so a full-bleed hero starts at the very top
   * of the viewport and shows through behind the nav.
   */
  overlay: boolean;
  /** "caps" = small uppercase letterspaced links, as used over a hero. */
  linkStyle: "normal" | "caps";
  /**
   * "inline"  — menu links sit in the bar (collapses to a hamburger on small screens)
   * "minimal" — only the logo, CTA and a hamburger at every width
   */
  menuStyle: "inline" | "minimal";
  background: string;
  textColor: string;
  borderColor: string;
  logoImage: string;
  items: NavItem[];
  cta: (NavItem & { bgColor: string; textColor: string }) | null;
}

export interface Footer {
  background: string;
  textColor: string;
  columns: FooterColumn[];
  social: SocialLink[];
  text: string;
}

/**
 * Physical-presence details, used only for LocalBusiness structured data.
 *
 * Off by default: a business node with a half-filled address is worse than
 * none, and most sites using this starter are not a local business.
 */
export interface Business {
  enabled: boolean;
  /** schema.org type — LocalBusiness, or something more specific. */
  type: string;
  streetAddress: string;
  locality: string;
  region: string;
  postalCode: string;
  country: string;
  telephone: string;
  email: string;
  priceRange: string;
  latitude: string;
  longitude: string;
  /** e.g. "Mo-Su 09:00-18:00" */
  openingHours: string;
  areaServed: string[];
}

/** A registration or licence number, emitted as a schema.org PropertyValue. */
export interface OrgIdentifier {
  name: string;
  value: string;
}

export interface Site {
  name: string;
  description: string;
  /** A URL, resolved from the upload relation on read. */
  defaultImage: string;
  sameAs: string[];
  /** BCP 47 tag driving `<html lang>`, `og:locale` and `inLanguage`. */
  locale: string;
  /** Bare handle, no leading @ — normalised on read. */
  twitterHandle: string;
  /**
   * Registration/licence numbers (USDOT, VAT, DUNS, …). Kept generic rather
   * than a fixed set of fields: which ones a business has is entirely
   * jurisdiction- and industry-specific, and a starter that named them would
   * be wrong for most sites.
   */
  identifiers: OrgIdentifier[];
  /**
   * Site-wide custom JSON-LD, as authored text. The escape hatch for any
   * schema.org node the structured fields do not cover; merged into every
   * page's @graph. Invalid JSON is dropped rather than breaking the page.
   */
  customSchema: string;
  /**
   * Extra BCP 47 locale tags this site should advertise via hreflang, e.g.
   * ["en-CA", "en-US"]. Empty by default. These are SEO alternate tags only —
   * the content is not translated — so each points at the same canonical URL,
   * the correct signal for one page served to several regional variants of a
   * language. Leave empty for a single-locale site.
   */
  alternateLocales: string[];
}

export interface Globals {
  site: Site;
  business: Business;
  header: Header;
  footer: Footer;
}

export const DEFAULT_GLOBALS: Globals = {
  site: {
    name: "nextblocks",
    description: "A site built with nextblocks.",
    defaultImage: "",
    sameAs: [],
    locale: "en",
    twitterHandle: "",
    identifiers: [],
    customSchema: "",
    alternateLocales: [],
  },
  business: {
    enabled: false,
    type: "LocalBusiness",
    streetAddress: "",
    locality: "",
    region: "",
    postalCode: "",
    country: "",
    telephone: "",
    email: "",
    priceRange: "",
    latitude: "",
    longitude: "",
    openingHours: "",
    areaServed: [],
  },
  header: {
    sticky: true,
    overlay: false,
    linkStyle: "normal",
    menuStyle: "inline",
    background: "#ffffff",
    textColor: "#171717",
    borderColor: "rgba(0,0,0,0.1)",
    logoImage: "",
    items: [{ label: "Home", href: "/" }],
    cta: null,
  },
  footer: {
    background: "#fafafa",
    textColor: "#525252",
    columns: [],
    social: [],
    // Empty: the design's own small print (src/site/chrome.json) is shown.
    text: "",
  },
};
