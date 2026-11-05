import type { CollectionConfig } from "payload";

// Tax rates. resolveTax (src/commerce/tax.ts) picks the first active rate matching
// the order's country/region and applies it to the chosen base at checkout.

const isEditor = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

export const TaxRates: CollectionConfig = {
  slug: "tax-rates",
  admin: {
    group: "Commerce",
    useAsTitle: "label",
    defaultColumns: ["label", "rateBps", "country", "region", "active"],
  },
  access: { read: () => true, create: isEditor, update: isEditor, delete: isEditor },
  fields: [
    {
      type: "row",
      fields: [
        { name: "label", type: "text", required: true, admin: { width: "40%" } },
        { name: "rateBps", type: "number", required: true, min: 0, admin: { width: "30%", description: "Basis points (1300 = 13%)." } },
        { name: "sortOrder", type: "number", defaultValue: 0, admin: { width: "15%" } },
        { name: "active", type: "checkbox", defaultValue: true, admin: { width: "15%" } },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "country", type: "text", admin: { width: "50%", description: "ISO code, or empty for any." } },
        { name: "region", type: "text", admin: { width: "50%", description: "Province/state (matches the shipping address), or empty for any." } },
      ],
    },
    {
      name: "base",
      type: "select",
      defaultValue: "subtotal",
      options: [
        { label: "Subtotal", value: "subtotal" },
        { label: "Subtotal + shipping", value: "subtotal_plus_shipping" },
      ],
      admin: { description: "What the tax is calculated on." },
    },
  ],
};
