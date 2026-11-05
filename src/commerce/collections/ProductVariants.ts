import type { Access, CollectionConfig } from "payload";

// A purchasable variant of a product. Price and inventory live here. A
// single-variant product has one variant (its default).

const isEditor = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

/** Staff see every variant; the public API only sees variants of Active products. */
const readActive: Access = ({ req }) => (req.user ? true : { "product.status": { equals: "active" } });

export const ProductVariants: CollectionConfig = {
  slug: "product-variants",
  admin: {
    group: "Commerce",
    useAsTitle: "sku",
    defaultColumns: ["sku", "label", "price", "inventory"],
  },
  access: {
    read: readActive,
    create: isEditor,
    update: isEditor,
    delete: isEditor,
  },
  fields: [
    { name: "product", type: "relationship", relationTo: "products", required: true, index: true },
    {
      type: "row",
      fields: [
        { name: "sku", type: "text", required: true, unique: true, admin: { width: "50%" } },
        { name: "label", type: "text", admin: { width: "50%", description: 'e.g. "750ml" or "Default".' } },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "price",
          type: "number",
          required: true,
          min: 0,
          admin: { width: "50%", description: "Price in cents (5995 = $59.95)." },
        },
        {
          name: "inventory",
          type: "number",
          min: 0,
          admin: {
            width: "50%",
            description: "Units in stock. Leave EMPTY for untracked (always available).",
          },
        },
      ],
    },
    { name: "weightGrams", type: "number", min: 0, admin: { description: "For shipping calculations (optional)." } },
  ],
};
