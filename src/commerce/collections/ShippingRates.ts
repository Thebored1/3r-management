import type { CollectionConfig } from "payload";

// Shipping rates. resolveShipping (src/commerce/shipping.ts) picks the first active
// rate matching the order's country and subtotal, and applies it at checkout.

const isEditor = ({ req }: { req: { user?: unknown } }) => Boolean(req.user);

export const ShippingRates: CollectionConfig = {
  slug: "shipping-rates",
  admin: {
    group: "Commerce",
    useAsTitle: "label",
    defaultColumns: ["label", "amount", "active", "sortOrder"],
  },
  access: { read: () => true, create: isEditor, update: isEditor, delete: isEditor },
  fields: [
    {
      type: "row",
      fields: [
        { name: "label", type: "text", required: true, admin: { width: "50%" } },
        { name: "sortOrder", type: "number", defaultValue: 0, admin: { width: "25%", description: "Lower = checked first." } },
        { name: "active", type: "checkbox", defaultValue: true, admin: { width: "25%" } },
      ],
    },
    {
      type: "row",
      fields: [
        { name: "amount", type: "number", required: true, min: 0, admin: { width: "50%", description: "Shipping cost in cents." } },
        { name: "currency", type: "text", defaultValue: "cad", admin: { width: "50%" } },
      ],
    },
    {
      name: "countries",
      type: "array",
      labels: { singular: "Country", plural: "Countries" },
      admin: { description: "ISO country codes this rate applies to. Empty = any country." },
      fields: [{ name: "code", type: "text", required: true }],
    },
    {
      type: "row",
      fields: [
        { name: "minSubtotal", type: "number", defaultValue: 0, min: 0, admin: { width: "50%", description: "Minimum cart subtotal (cents) for this rate." } },
        { name: "freeOverSubtotal", type: "number", min: 0, admin: { width: "50%", description: "Free shipping at/above this subtotal (cents). Empty = never free." } },
      ],
    },
  ],
};
