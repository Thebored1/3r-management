// The starter's example content: one home page and the Site Settings it needs.
// A site built on nextblocks replaces this file with its own pages (see
// src/seed/index.ts). The block tree is the plain shape the API accepts (see
// GET /api/blocks); it is compiled and sanitised on the way in exactly as an
// agent's POST would be.

import type { SeedPage } from "./index";

const INK = "#0c0d0e";
const CREAM = "#f3efea";

const homeLayout = {
  type: "Section",
  props: { style: { pt: 0, pb: 0, pl: 0, pr: 0, maxWidth: 0 } },
  children: [
    {
      type: "Section",
      props: {
        heightVh: 70,
        valign: "center",
        style: { pt: 96, pb: 96, pl: 40, pr: 40, bg: INK, color: CREAM, maxWidth: 1100 },
      },
      children: [
        {
          type: "Text",
          props: {
            html: "<p>Your eyebrow</p>",
            size: 11, weight: 600, tracking: 0.22, transform: "uppercase",
            style: { pt: 0, pb: 16, pl: 0, pr: 0, color: "#a3a3a3" },
          },
        },
        {
          type: "Heading",
          props: {
            text: "Build pages from blocks.",
            level: 1, size: 64, weight: 400, tracking: -0.03, lineHeight: 1.08, maxWidth: 760,
            style: { pt: 0, pb: 24, pl: 0, pr: 0, color: "#ffffff" },
          },
        },
        {
          type: "Text",
          props: {
            html: "<p>Edit this on the canvas in the admin, or write to it over the API. Both drive the same document.</p>",
            size: 18, lineHeight: 1.65,
            style: { pt: 0, pb: 32, pl: 0, pr: 0, color: "#d4d4d4", maxWidth: 560 },
          },
        },
        {
          type: "Row",
          props: { gap: 16, justify: "start", vAlign: "center", style: { pt: 0, pb: 0, pl: 0, pr: 0 } },
          children: [
            {
              type: "Button",
              props: {
                label: "Primary action", href: "#", size: "lg", variant: "solid",
                icon: "arrow-right", bgColor: "#ffffff", textColor: "#000000", radius: 999,
                style: { pt: 0, pb: 0, pl: 0, pr: 0 },
              },
            },
            {
              type: "Button",
              props: {
                label: "Secondary", href: "#", size: "lg", variant: "glass",
                icon: "none", textColor: "#ffffff", radius: 999,
                style: { pt: 0, pb: 0, pl: 0, pr: 0 },
              },
            },
          ],
        },
      ],
    },
    {
      type: "Section",
      props: { style: { pt: 88, pb: 88, pl: 40, pr: 40, bg: "#f9f8f6", color: "#18181b", maxWidth: 1100 } },
      children: [
        {
          type: "Heading",
          props: {
            text: "Three across", level: 2, size: 40, weight: 400, tracking: -0.03, lineHeight: 1.15,
            style: { pt: 0, pb: 32, pl: 0, pr: 0, color: "#18181b" },
          },
        },
        {
          type: "Columns",
          props: { count: 3, gap: 24, widths: [1, 1, 1], style: { pt: 0, pb: 0, pl: 0, pr: 0 } },
          slots: Object.fromEntries(
            ["First", "Second", "Third"].map((name, i) => [
              `col-${i}`,
              [
                {
                  type: "Card",
                  props: {
                    bg: "#ffffff", borderColor: "rgba(0,0,0,0.1)", borderWidth: 1,
                    radius: 16, padding: 28, shadow: "none", hover: "lift", fullHeight: true,
                    style: { pt: 0, pb: 0, pl: 0, pr: 0 },
                  },
                  children: [
                    { type: "Icon", props: { name: "sparkles", size: 22, strokeWidth: 1.5, color: "#18181b", style: { pt: 0, pb: 14, pl: 0, pr: 0 } } },
                    { type: "Heading", props: { text: name, level: 3, size: 19, weight: 500, tracking: -0.01, lineHeight: 1.3, style: { pt: 0, pb: 8, pl: 0, pr: 0, color: "#18181b" } } },
                    { type: "Text", props: { html: "<p>Drop any block inside a card — image, heading, text, button.</p>", size: 14, lineHeight: 1.65, style: { pt: 0, pb: 0, pl: 0, pr: 0, color: "#6b6559" } } },
                  ],
                },
              ],
            ]),
          ),
        },
      ],
    },
  ],
};

export const EXAMPLE_GLOBALS = {
  site: { name: "nextblocks", description: "A starter built on Payload with an on-canvas block editor." },
  header: {
    sticky: true, overlay: false, linkStyle: "normal", menuStyle: "inline",
    background: "#ffffff", textColor: "#171717", borderColor: "rgba(0,0,0,0.1)",
    items: [{ label: "Home", href: "/" }],
    cta: { enabled: false },
  },
  footer: {
    background: "#fafafa", textColor: "#525252",
    text: "© nextblocks", columns: [], social: [],
  },
};

export const EXAMPLE_PAGES: SeedPage[] = [
  {
    title: "Home",
    slug: "home",
    layout: homeLayout,
    description:
      "A Next.js and Payload starter with an on-canvas block editor: click text on the real page and type.",
  },
];
