import type { Access, CollectionConfig } from "payload";
import { commitStock, releaseStock, type StockLine } from "../inventory";

// A placed order. Created from a cart at checkout with server-computed totals and
// snapshotted line items (so later price/variant changes never rewrite history).
// Created only by checkout (overrideAccess); staff may read and advance status.

const isEditor: Access = ({ req }) => Boolean(req.user);
const ro = { readOnly: true } as const;
/* eslint-disable @typescript-eslint/no-explicit-any */

export const Orders: CollectionConfig = {
  slug: "orders",
  admin: {
    group: "Commerce",
    useAsTitle: "orderNumber",
    defaultColumns: ["orderNumber", "email", "status", "paymentStatus", "total", "createdAt"],
  },
  access: {
    create: () => false, // checkout only, via overrideAccess
    read: isEditor,
    update: isEditor, // status changes / fulfilment
    delete: isEditor,
  },
  fields: [
    {
      type: "row",
      fields: [
        { name: "orderNumber", type: "text", index: true, admin: { ...ro, width: "50%" } },
        {
          name: "status",
          type: "select",
          defaultValue: "pending",
          options: [
            { label: "Pending", value: "pending" },
            { label: "Paid", value: "paid" },
            { label: "Fulfilled", value: "fulfilled" },
            { label: "Cancelled", value: "cancelled" },
            { label: "Refunded", value: "refunded" },
          ],
          admin: { width: "50%" },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "paymentStatus",
          type: "select",
          defaultValue: "awaiting",
          options: [
            { label: "Awaiting payment", value: "awaiting" },
            { label: "Paid", value: "paid" },
            { label: "Failed", value: "failed" },
            { label: "Refunded", value: "refunded" },
          ],
          admin: { ...ro, width: "50%" },
        },
        { name: "paymentProvider", type: "text", admin: { ...ro, width: "50%" } },
      ],
    },
    // Customer
    {
      type: "row",
      fields: [
        { name: "name", type: "text", required: true, admin: { ...ro, width: "50%" } },
        { name: "email", type: "email", required: true, admin: { ...ro, width: "50%" } },
      ],
    },
    { name: "phone", type: "text", admin: ro },
    // Shipping address
    {
      name: "shippingAddress",
      type: "group",
      fields: [
        { name: "line1", type: "text", admin: ro },
        { name: "line2", type: "text", admin: ro },
        {
          type: "row",
          fields: [
            { name: "city", type: "text", admin: { ...ro, width: "50%" } },
            { name: "region", type: "text", admin: { ...ro, width: "50%" } },
          ],
        },
        {
          type: "row",
          fields: [
            { name: "postalCode", type: "text", admin: { ...ro, width: "50%" } },
            { name: "country", type: "text", admin: { ...ro, width: "50%" } },
          ],
        },
      ],
    },
    // Snapshotted line items
    {
      name: "items",
      type: "array",
      admin: ro,
      fields: [
        { name: "variant", type: "relationship", relationTo: "product-variants" },
        { name: "title", type: "text" },
        { name: "sku", type: "text" },
        { name: "unitPrice", type: "number", min: 0 },
        { name: "quantity", type: "number", min: 1 },
        { name: "lineTotal", type: "number", min: 0 },
      ],
    },
    // Money (cents)
    {
      type: "row",
      fields: [
        { name: "subtotal", type: "number", min: 0, admin: { ...ro, width: "20%" } },
        { name: "shipping", type: "number", min: 0, defaultValue: 0, admin: { ...ro, width: "20%" } },
        { name: "tax", type: "number", min: 0, defaultValue: 0, admin: { ...ro, width: "20%" } },
        { name: "total", type: "number", min: 0, admin: { ...ro, width: "20%" } },
        { name: "currency", type: "text", defaultValue: "cad", admin: { ...ro, width: "20%" } },
      ],
    },
    { name: "notes", type: "textarea", admin: ro },
    { name: "emailedAt", type: "date", admin: { ...ro, description: "When the confirmation email was sent." } },
    {
      name: "stockShortfall",
      type: "text",
      admin: {
        ...ro,
        condition: (data) => Boolean(data?.stockShortfall),
        description: "Stock could not be taken when this order was paid. Restock (or refund) and re-save the order.",
      },
    },
    { name: "stockCommitted", type: "checkbox", admin: { hidden: true } },
    { name: "stockRestored", type: "checkbox", admin: { hidden: true } },
  ],
  hooks: {
    afterChange: [
      // Stock follows payment. It is taken the first time the order is saved in a
      // paid state (webhook, instant capture, or staff marking a manual order
      // Paid/Fulfilled) and returned if a paid order is later cancelled. An unpaid
      // order never holds stock. If stock ran out before payment, the shortfall is
      // recorded on the order; re-saving it after restocking retries.
      async ({ req, doc, previousDoc, context }) => {
        if (context?.skipStockHook) return doc;
        const d = doc as any;
        const lines: StockLine[] = (d.items ?? []).map((i: any) => ({
          variant: i.variant?.id ?? i.variant,
          quantity: Number(i.quantity) || 0,
        }));
        const flag = (data: Record<string, unknown>) =>
          req.payload.update({
            collection: "orders",
            id: d.id,
            overrideAccess: true,
            req,
            context: { skipStockHook: true },
            data: data as any,
          });

        const paid = d.paymentStatus === "paid" || d.status === "paid" || d.status === "fulfilled";
        if (paid && !d.stockCommitted && d.status !== "cancelled") {
          const result = await commitStock(req.payload, lines, req);
          if (result.ok) {
            await flag({ stockCommitted: true, stockShortfall: null });
          } else {
            const line = (d.items ?? []).find((i: any) => String(i.variant?.id ?? i.variant) === String(result.variant));
            req.payload.logger.error(`[commerce] order ${d.orderNumber}: not enough stock for ${line?.sku ?? result.variant} at payment`);
            await flag({ stockShortfall: `Not enough stock for ${line?.sku ?? `variant ${result.variant}`} when payment was recorded.` });
          }
        } else if (d.stockCommitted && d.status === "cancelled" && (previousDoc as any)?.status !== "cancelled") {
          await releaseStock(req.payload, lines, req);
          await flag({ stockCommitted: false, stockRestored: true });
        }
        return doc;
      },
    ],
  },
};
