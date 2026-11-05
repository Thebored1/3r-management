import type { Access, CollectionConfig } from "payload";

// One row per payment attempt against an order. Written by checkout and the
// payment webhooks (overrideAccess). Immutable history for reconciliation.

const isEditor: Access = ({ req }) => Boolean(req.user);
const ro = { readOnly: true } as const;

export const Payments: CollectionConfig = {
  slug: "payments",
  admin: {
    group: "Commerce",
    useAsTitle: "id",
    defaultColumns: ["order", "provider", "status", "amount", "createdAt"],
  },
  access: {
    create: () => false, // checkout / webhook only
    read: isEditor,
    update: () => false,
    delete: isEditor,
  },
  fields: [
    { name: "order", type: "relationship", relationTo: "orders", required: true, index: true, admin: ro },
    { name: "provider", type: "text", required: true, admin: ro },
    { name: "providerRef", type: "text", index: true, admin: { ...ro, description: "Provider intent/charge id." } },
    {
      name: "status",
      type: "select",
      defaultValue: "created",
      options: [
        { label: "Created", value: "created" },
        { label: "Succeeded", value: "succeeded" },
        { label: "Failed", value: "failed" },
        { label: "Refunded", value: "refunded" },
      ],
      admin: ro,
    },
    {
      type: "row",
      fields: [
        { name: "amount", type: "number", min: 0, admin: { ...ro, width: "50%", description: "Cents." } },
        { name: "currency", type: "text", defaultValue: "cad", admin: { ...ro, width: "50%" } },
      ],
    },
    { name: "raw", type: "json", admin: { ...ro, description: "Raw provider payload." } },
  ],
};
