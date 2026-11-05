import type { CollectionConfig } from "payload";
import { APIError } from "payload";
import { compile, compileExisting, type DocNode } from "../lib/doc";

/**
 * Accept either the simple block tree or already-compiled editor
 * nodes, and refuse anything invalid with a message an agent can
 * act on ("Unknown block type X. Known types: …") instead of a
 * bare schema rejection.
 */
function normalizeLayout(layout: unknown): unknown {
  if (!layout || typeof layout !== "object") return layout;

  // Compiled editor nodes already — a flat map keyed by node id. Validated
  // rather than trusted: it is not "already checked" just because it is
  // shaped like editor output, and this is the path an API client takes to
  // skip every guard rail the authored tree gets. Rich text is scrubbed,
  // numbers clamped, unknown types refused and cycles rejected — a node
  // listing an ancestor among its children would otherwise render as
  // unbounded recursion on every request for that page.
  if ("ROOT" in (layout as Record<string, unknown>)) {
    const { nodes, errors } = compileExisting(layout);
    if (errors.length) throw new APIError(errors.join(" "), 400);
    return nodes;
  }

  // Otherwise treat it as an authored tree and compile it.
  const looksLikeTree =
    Array.isArray(layout) || typeof (layout as DocNode).type === "string";
  if (!looksLikeTree) return layout;

  const { nodes, errors } = compile(layout as DocNode | DocNode[]);
  if (errors.length) throw new APIError(errors.join(" "), 400);
  return nodes;
}

/**
 * A page.
 *
 * Metadata (title, slug, SEO) uses Payload's normal forms, which
 * is what forms are genuinely good at. The visual layout lives in
 * a single JSON field whose admin UI is replaced by our canvas,
 * so editors still click text on the real design and type.
 *
 * Drafts are on, autosave is deliberately off: the canvas writes
 * to form state on every keystroke, and autosave would turn that
 * into a write storm and a noisy version history.
 */
export const Pages: CollectionConfig = {
  slug: "pages",
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "updatedAt"],
    // "Preview" button in the admin → the /preview route, which turns on
    // Next draft mode and shows this page (draft included) on the real design.
    preview: (doc) => {
      const slug = String((doc as { slug?: string })?.slug ?? "");
      const path = !slug || slug === "home" ? "/" : `/${slug}`;
      return `/preview?path=${encodeURIComponent(path)}`;
    },
  },
  access: {
    // Drafts stay private; published pages are public.
    read: ({ req }) => (req.user ? true : { _status: { equals: "published" } }),
  },
  versions: {
    drafts: {
      autosave: false,
    },
    maxPerDoc: 25,
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (data && data.layout !== undefined) {
          data.layout = normalizeLayout(data.layout);
        }
        return data;
      },
    ],
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        description: 'Use "home" for the front page.',
      },
    },
    // The meta description used to live here. It is now `meta.description`,
    // added by the SEO plugin alongside the share image, canonical and the
    // rest — one place for everything a search engine reads.
    {
      name: "layout",
      type: "json",
      label: "Page layout",
      admin: {
        components: {
          // Replaces the default JSON editor with the block canvas.
          Field: "/editor/LayoutCanvas#LayoutCanvas",
        },
      },
    },
  ],
};
