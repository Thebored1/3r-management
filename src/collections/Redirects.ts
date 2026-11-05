import type { Access, CollectionConfig } from "payload";

// ============================================================
// Editor-managed redirects.
//
// next.config redirects are baked at build time — fine for a
// developer, useless to an editor who just renamed a page and
// needs the old URL to keep working today. This collection is
// resolved at request time in the (site) catch-all: when a slug
// matches no page, a redirect for that path is honoured before
// the 404. A real page always wins over a redirect of the same
// path, so a redirect can never shadow live content.
// ============================================================

/** Any signed-in editor may manage redirects; reads are public so the
 *  request-time resolver can see them without a session. */
const authed: Access = ({ req }) => Boolean(req.user);

/** Leading slash, no trailing slash (except root), trimmed. So "/old/" and
 *  "old" both store as "/old" and match the resolver's lookup key. */
function normalizePath(input: unknown): string {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  // A full URL as a `from` makes no sense — we only ever match a local path.
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const trimmed = withSlash.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export const Redirects: CollectionConfig = {
  slug: "redirects",
  admin: {
    group: "Site",
    useAsTitle: "from",
    defaultColumns: ["from", "to", "permanent"],
    description: "Send an old path to a new one. Applied when the old path matches no page.",
  },
  access: {
    read: () => true,
    create: authed,
    update: authed,
    delete: authed,
  },
  fields: [
    {
      name: "from",
      type: "text",
      required: true,
      unique: true,
      index: true,
      label: "From (old path)",
      admin: { placeholder: "/old-page", description: "The path to redirect from, e.g. /old-page." },
    },
    {
      name: "to",
      type: "text",
      required: true,
      label: "To (destination)",
      admin: { placeholder: "/new-page", description: "A path (/new-page) or a full URL." },
    },
    {
      name: "permanent",
      type: "checkbox",
      defaultValue: true,
      admin: {
        description:
          "On = 308 permanent (tells search engines the move is forever). Off = 307 temporary.",
      },
    },
  ],
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (!data) return data;
        const from = normalizePath(data.from);
        // A destination path is normalised too, but a full URL is left as-is.
        const to =
          typeof data.to === "string" && /^https?:\/\//i.test(data.to.trim())
            ? data.to.trim()
            : normalizePath(data.to);
        // A redirect to itself is a loop that would 3xx forever.
        if (from && from === to) {
          throw new Error("A redirect cannot point at its own path.");
        }
        return { ...data, from, to };
      },
    ],
  },
};
