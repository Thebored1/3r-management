import type { Access, CollectionConfig } from "payload";

// Sellable product. Content (title/description/images) lives here; price and stock
// live on its variants. A single-variant product still has one variant (its
// default), so pricing has exactly one home.

const isEditor = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

/** Staff see everything; the public API only ever sees Active products. */
const readActive: Access = ({ req }) => (req.user ? true : { status: { equals: "active" } });

export const Products: CollectionConfig = {
  slug: "products",
  admin: {
    group: "Commerce",
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "status", "updatedAt"],
  },
  access: {
    read: readActive, // drafts and archived products stay private
    create: isEditor,
    update: isEditor,
    delete: isEditor,
  },
  fields: [
    {
      type: "row",
      fields: [
        { name: "title", type: "text", required: true, admin: { width: "60%" } },
        {
          name: "slug",
          type: "text",
          required: true,
          unique: true,
          index: true,
          admin: { width: "40%", description: "URL segment for the product." },
        },
      ],
    },
    {
      name: "status",
      type: "select",
      defaultValue: "draft",
      options: [
        { label: "Draft", value: "draft" },
        { label: "Active", value: "active" },
        { label: "Archived", value: "archived" },
      ],
      admin: { description: "Only Active products are sellable on the storefront." },
    },
    { name: "description", type: "textarea" },
    { name: "images", type: "upload", relationTo: "media", hasMany: true },
    {
      name: "basePrice",
      type: "number",
      min: 0,
      admin: {
        description:
          "Display/base price in cents (e.g. 5995 = $59.95). The sold price comes from the chosen variant.",
      },
    },
  ],
};
