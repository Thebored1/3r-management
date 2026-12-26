import type { GlobalConfig } from "payload";
import { SOCIAL_ICONS } from "../lib/globals";
import { validateJsonLd } from "../fields/seo";

/**
 * Header, footer and site-wide settings.
 *
 * These are genuinely form-shaped data — lists of links, colours,
 * toggles — so Payload's generated forms are the right tool here.
 * Only the page layout needs the canvas.
 */
export const SiteSettings: GlobalConfig = {
  slug: "site-settings",
  access: { read: () => true },
  admin: { group: "Site" },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          name: "site",
          label: "Site",
          fields: [
            { name: "name", type: "text", required: true, defaultValue: "nextblocks" },
            {
              name: "description",
              type: "textarea",
              admin: { description: "Default meta description." },
            },
            {
              name: "defaultImage",
              type: "upload",
              relationTo: "media",
              label: "Default share image",
              admin: {
                description:
                  "Used when a link is pasted into WhatsApp, LinkedIn or Slack, for any page that sets no image of its own. 1200x630 works everywhere; keep text large, because it is usually shown small and cropped.",
              },
            },
            {
              type: "row",
              fields: [
                {
                  name: "locale",
                  type: "text",
                  defaultValue: "en",
                  label: "Language",
                  admin: {
                    width: "50%",
                    description:
                      "BCP 47 tag — en, en-GB, de, pt-BR. Sets the lang attribute on every page, which is what a screen reader picks its pronunciation from and what a search engine reads to decide who to show the page to.",
                  },
                },
                {
                  name: "twitterHandle",
                  type: "text",
                  label: "X / Twitter handle",
                  admin: {
                    width: "50%",
                    description:
                      "With or without the @. Attributes the share card to the account; leave blank if there isn't one.",
                    placeholder: "@example",
                  },
                },
              ],
            },
            {
              name: "sameAs",
              type: "array",
              label: "Social profiles",
              admin: {
                description:
                  "Full URLs to profiles for this same organisation. Search engines use them to connect the site to those accounts, so only list ones you control.",
              },
              fields: [{ name: "url", type: "text", required: true }],
            },
            {
              name: "identifiers",
              type: "array",
              label: "Business identifiers",
              admin: {
                description:
                  "Registration or licence numbers, added to the Organization as schema.org PropertyValue. Kept generic because which ones a business has is jurisdiction-specific — a US carrier has a USDOT and MC number, a EU company a VAT number.",
              },
              fields: [
                {
                  name: "name",
                  type: "text",
                  required: true,
                  admin: { description: 'What the number is, e.g. "USDOT", "VAT", "DUNS".' },
                },
                { name: "value", type: "text", required: true },
              ],
            },
            {
              name: "customSchema",
              type: "textarea",
              label: "Custom structured data (JSON-LD)",
              admin: {
                description:
                  "Advanced. Extra schema.org node(s) as JSON — one object, or an array of them — merged into every page's structured data. For anything the fields above do not cover. Invalid JSON is ignored rather than breaking the site.",
              },
              validate: validateJsonLd,
            },
            {
              name: "alternateLocales",
              type: "array",
              label: "Alternate languages (hreflang)",
              admin: {
                description:
                  "BCP 47 tags for regional variants of the same content, e.g. en-CA and en-US. Each emits an hreflang tag pointing at the same page, plus x-default. SEO signal only — it does not translate content. Leave empty for a single-locale site.",
              },
              fields: [
                {
                  name: "locale",
                  type: "text",
                  required: true,
                  admin: { placeholder: "en-CA" },
                },
              ],
            },
          ],
        },
        {
          name: "business",
          label: "Business",
          description:
            "Physical-presence details for search engines. Only worth filling in for a business with a real address; leave disabled otherwise.",
          fields: [
            {
              name: "enabled",
              type: "checkbox",
              defaultValue: false,
              label: "Publish business details to search engines",
              admin: {
                description:
                  "Off by default. A half-filled address is treated as a quality problem, so publish this only once the fields below are right — and make them match your Google Business Profile exactly.",
              },
            },
            {
              name: "type",
              type: "text",
              defaultValue: "LocalBusiness",
              label: "Schema type",
              admin: {
                description:
                  "LocalBusiness suits most. schema.org has more specific types (Restaurant, Dentist, ProfessionalService) and one of those is worth using when it fits.",
              },
            },
            {
              type: "row",
              fields: [
                { name: "telephone", type: "text", admin: { width: "50%" } },
                { name: "email", type: "text", admin: { width: "50%" } },
              ],
            },
            { name: "streetAddress", type: "text" },
            {
              type: "row",
              fields: [
                { name: "locality", type: "text", label: "City", admin: { width: "50%" } },
                { name: "region", type: "text", label: "State", admin: { width: "50%" } },
              ],
            },
            {
              type: "row",
              fields: [
                { name: "postalCode", type: "text", admin: { width: "50%" } },
                {
                  name: "country",
                  type: "text",
                  admin: { width: "50%", description: "Two-letter code, e.g. IN." },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "latitude",
                  type: "text",
                  admin: {
                    width: "50%",
                    description: "From Google Maps: right-click your pin, the numbers at the top.",
                  },
                },
                { name: "longitude", type: "text", admin: { width: "50%" } },
              ],
            },
            {
              name: "openingHours",
              type: "text",
              admin: { description: 'Schema format, e.g. "Mo-Sa 10:00-19:00".' },
            },
            {
              name: "priceRange",
              type: "text",
              admin: { description: 'Coarse on purpose, e.g. "₹₹" or "$$".' },
            },
            {
              name: "areaServed",
              type: "array",
              label: "Areas served",
              admin: { description: "Cities or regions you work in." },
              fields: [{ name: "name", type: "text", required: true }],
            },
          ],
        },
        {
          name: "header",
          label: "Header",
          fields: [
            { name: "sticky", admin: { hidden: true }, type: "checkbox", defaultValue: true, label: "Stick to top on scroll" },
            {
              name: "overlay", admin: { hidden: true },
              type: "checkbox",
              defaultValue: false,
              label: "Sit over the page",
            },
            {
              name: "linkStyle", admin: { hidden: true },
              type: "select",
              defaultValue: "normal",
              options: [
                { label: "Normal", value: "normal" },
                { label: "Small caps", value: "caps" },
              ],
            },
            {
              name: "menuStyle", admin: { hidden: true },
              type: "select",
              defaultValue: "inline",
              options: [
                { label: "Links in bar", value: "inline" },
                { label: "Logo + button only", value: "minimal" },
              ],
            },
            { name: "logoImage", type: "upload", relationTo: "media", admin: { description: "Replaces the logo in the header and footer. Use a transparent PNG or WebP, about 243 x 70 pixels or larger in the same shape." } },
            { name: "background", admin: { hidden: true }, type: "text", defaultValue: "#ffffff" },
            { name: "textColor", admin: { hidden: true }, type: "text", defaultValue: "#171717" },
            { name: "borderColor", admin: { hidden: true }, type: "text", defaultValue: "rgba(0,0,0,0.1)" },
            {
              name: "items",
              type: "array",
              label: "Menu items",
              fields: [
                { name: "label", type: "text", required: true },
                { name: "href", type: "text", required: true },
                {
                  name: "children",
                  type: "array",
                  label: "Dropdown links",
                  admin: {
                    description:
                      "Optional. Sub-links shown in a dropdown under this item. The parent still links to its own href.",
                  },
                  fields: [
                    { name: "label", type: "text", required: true },
                    { name: "href", type: "text", required: true },
                  ],
                },
              ],
            },
            {
              name: "cta",
              type: "group",
              label: "Call-to-action button",
              fields: [
                { name: "enabled", type: "checkbox", defaultValue: false },
                { name: "label", type: "text" },
                { name: "href", type: "text" },
                { name: "bgColor", admin: { hidden: true }, type: "text", defaultValue: "#171717" },
                { name: "textColor", admin: { hidden: true }, type: "text", defaultValue: "#ffffff" },
              ],
            },
          ],
        },
        {
          name: "footer",
          label: "Footer",
          fields: [
            { name: "background", admin: { hidden: true }, type: "text", defaultValue: "#fafafa" },
            { name: "textColor", admin: { hidden: true }, type: "text", defaultValue: "#525252" },
            { name: "text", type: "text", label: "Small print" },
            {
              name: "columns",
              type: "array",
              label: "Link columns",
              fields: [
                { name: "title", type: "text", required: true },
                {
                  name: "links",
                  type: "array",
                  fields: [
                    { name: "label", type: "text", required: true },
                    { name: "href", type: "text", required: true },
                  ],
                },
              ],
            },
            {
              name: "social", admin: { hidden: true },
              type: "array",
              label: "Social links",
              fields: [
                { name: "label", type: "text", required: true },
                { name: "href", type: "text", required: true },
                {
                  name: "icon",
                  type: "select",
                  defaultValue: "globe",
                  options: SOCIAL_ICONS.map((i) => ({ label: i, value: i })),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};
