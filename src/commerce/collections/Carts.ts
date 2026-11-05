import type { CollectionConfig } from "payload";

// Server-side cart, keyed by a `cart_id` cookie. Items reference variants; the
// unitPrice is snapshotted at add-time for display, but checkout re-prices from
// the DB so a stale snapshot can never be charged. Not user-facing in the admin
// beyond support/debugging.

export const Carts: CollectionConfig = {
  slug: "carts",
  admin: { group: "Commerce", useAsTitle: "id", defaultColumns: ["id", "status", "currency", "updatedAt"] },
  access: {
    // Carts are addressed by the cookie id via server code (overrideAccess), not
    // by public API. Signed-in staff may read for support.
    read: ({ req }) => Boolean(req.user),
    create: () => false,
    update: () => false,
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: "status",
      type: "select",
      defaultValue: "open",
      options: [
        { label: "Open", value: "open" },
        { label: "Converted", value: "converted" },
        { label: "Abandoned", value: "abandoned" },
      ],
    },
    { name: "currency", type: "text", defaultValue: "cad" },
    {
      name: "items",
      type: "array",
      fields: [
        { name: "variant", type: "relationship", relationTo: "product-variants", required: true },
        { name: "quantity", type: "number", required: true, min: 1 },
        { name: "unitPrice", type: "number", required: true, min: 0, admin: { description: "Snapshot in cents; re-priced at checkout." } },
      ],
    },
  ],
};
