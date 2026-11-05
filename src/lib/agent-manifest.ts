import { authorableBlocks, BLOCK_SCHEMA } from "@/blocks/manifest";
import { SOCIAL_ICONS } from "./globals";

// ============================================================
// The self-describing contract served at GET /api/blocks.
//
// An agent starts here with no prior knowledge of this site and
// learns every block, prop, default and constraint, the document
// shape, and which endpoints to call.
// ============================================================

export function agentManifest() {
  return {
    documentFormat: {
      description:
        "Pages are a tree of blocks: { type, props, children[], slots{} }. `children` is for canvas blocks (Section). " +
        "`slots` is for named regions (Columns uses col-0, col-1, …). You never write node ids or parent links — " +
        "send this tree as the `layout` field and the server compiles it.",
      example: {
        type: "Section",
        props: { style: { pt: 80, pb: 80, maxWidth: 1100 } },
        children: [
          { type: "Heading", props: { text: "Our work", level: 1, size: 52 } },
          { type: "Text", props: { html: "<p>Intro with <strong>bold</strong> text.</p>" } },
          {
            type: "Columns",
            props: { count: 2, gap: 32, widths: [2, 1] },
            slots: {
              "col-0": [{ type: "Text", props: { html: "<p>Left column.</p>" } }],
              "col-1": [{ type: "ImageBlock", props: { src: "/uploads/photo.jpg", alt: "Studio" } }],
            },
          },
        ],
      },
    },
    endpoints: {
      "POST /api/users/login": "Authenticate. Send { email, password }; use the returned token as `Authorization: JWT <token>`.",
      "GET /api/blocks": "This document.",
      "GET /api/pages": "List pages.",
      "POST /api/pages": "Create a page. Body: { title, slug, description?, layout, _status? }.",
      "GET /api/pages/:id": "Read one page.",
      "PATCH /api/pages/:id": "Update a page — send only the fields you are changing.",
      "DELETE /api/pages/:id": "Delete a page.",
      "GET /api/globals/site-settings": "Header, footer and site settings.",
      "POST /api/globals/site-settings": "Update header, footer and site settings.",
      "POST /api/media": "Upload an image (multipart, field name `file`). Returns a doc whose `url` you can use as an image src.",
    },
    layoutField:
      "`layout` accepts either the block tree above, or already-compiled editor nodes. A tree is compiled and validated " +
      "on write, so invalid block types or props are rejected with an explanatory message rather than silently stored.",
    concurrency:
      "Payload locks a document while someone is editing it in the admin, and keeps version history. If a write is " +
      "rejected because the document is locked, wait and retry rather than forcing.",
    blocks: authorableBlocks().map((b) => ({
      type: b.name,
      description: b.description,
      acceptsChildren: Boolean(b.canvas),
      slots: b.name === "Columns" ? "col-0 … col-(count-1), set by the `count` prop" : b.slots ? "dynamic" : null,
      props: Object.fromEntries(
        Object.entries(b.props).map(([key, p]) => [
          key,
          {
            kind: p.kind,
            default: p.default,
            description: p.description,
            ...(p.options ? { options: p.options } : {}),
            ...(p.min !== undefined ? { min: p.min } : {}),
            ...(p.max !== undefined ? { max: p.max } : {}),
            ...(p.itemFields ? { itemFields: p.itemFields } : {}),
            ...(p.media ? { media: p.media } : {}),
          },
        ]),
      ),
    })),
    internalBlocks: Object.values(BLOCK_SCHEMA).filter((b) => b.internal).map((b) => b.name),
    siteSettings: {
      description: "Chrome around every page. Send whole sections; arrays replace the existing list.",
      shape: {
        site: { name: "string", description: "string" },
        header: {
          sticky: "boolean",
          menuStyle: '"inline" | "minimal"',
          background: "CSS colour",
          textColor: "CSS colour",
          borderColor: "CSS colour",
          logoImage: "Media document id (upload via POST /api/media first)",
          items: "[{ label, href }]",
          cta: "{ enabled, label, href, bgColor, textColor }",
        },
        footer: {
          background: "CSS colour",
          textColor: "CSS colour",
          text: "string",
          columns: "[{ title, links: [{ label, href }] }]",
          social: `[{ label, href, icon }] — icon is one of ${SOCIAL_ICONS.join(", ")}`,
        },
      },
    },
  };
}
