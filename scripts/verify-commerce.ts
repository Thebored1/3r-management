// End-to-end check of the commerce core on SQLite (no external services). Run:
//   node --env-file=.env node_modules/.bin/payload run scripts/verify-commerce.ts
import { getPayload } from "payload";
import config from "../src/payload.config";
import { createCart, addItem, cartView } from "../src/commerce/cart";
import { createOrderFromCart } from "../src/commerce/checkout";
import { getPaymentProvider } from "../src/commerce/providers";

/* eslint-disable @typescript-eslint/no-explicit-any */
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("ASSERT FAILED: " + msg);
  console.log("  ✓ " + msg);
}

const payload = await getPayload({ config });

// 1. Catalogue
const product = (await payload.create({
  collection: "products",
  overrideAccess: true,
  data: { title: "Test Vodka", slug: "test-vodka-" + Date.now().toString(36), status: "active", basePrice: 5995 } as any,
})) as any;
const variant = (await payload.create({
  collection: "product-variants",
  overrideAccess: true,
  data: { product: product.id, sku: "SKU-" + Date.now().toString(36), label: "750ml", price: 5995, inventory: 10 } as any,
})) as any;
console.log("catalogue:");
assert(!!product.id && !!variant.id, "product + variant created");

// 2. Cart
const cartId = await createCart(payload);
await addItem(payload, cartId, variant.id, 2);
const view = await cartView(payload, cartId);
console.log("cart:");
assert(view?.itemCount === 2, "cart itemCount = 2");
assert(view?.subtotal === 11990, "cart subtotal = 11990 cents (2 × 5995)");

// 3. Checkout (manual provider)
const result = await createOrderFromCart(payload, {
  cartId,
  customer: { name: "Jane Buyer", email: "jane@example.com", phone: "+1 555 0100" },
  address: { line1: "1 Main St", city: "Burlington", region: "ON", postalCode: "L7L2Y6", country: "CA" },
  providerName: "manual",
});
console.log("checkout:");
assert(result.ok, "checkout ok");
assert(result.total === 11990, "order total = 11990 cents");
assert(result.provider === "manual", "provider = manual");

const order = (await payload.findByID({ collection: "orders", id: result.orderId!, overrideAccess: true })) as any;
assert(order.paymentStatus === "awaiting", "order paymentStatus = awaiting (manual)");
assert(order.status === "pending", "order status = pending");
assert(Array.isArray(order.items) && order.items.length === 1, "order has 1 snapshotted line item");
assert(order.items[0].lineTotal === 11990, "line item total snapshotted = 11990");

const pays = await payload.find({ collection: "payments", where: { order: { equals: result.orderId } }, overrideAccess: true });
assert(pays.docs.length === 1, "one payment row created");
assert((pays.docs[0] as any).provider === "manual", "payment provider = manual");

// 4. Stock follows payment: the unpaid order holds none; marking it paid takes it.
const v2 = (await payload.findByID({ collection: "product-variants", id: variant.id, overrideAccess: true })) as any;
assert(Number(v2.inventory) === 10, "unpaid order takes no stock (still 10)");
await payload.update({ collection: "orders", id: result.orderId!, overrideAccess: true, data: { status: "paid" } as any });
const v3 = (await payload.findByID({ collection: "product-variants", id: variant.id, overrideAccess: true })) as any;
assert(Number(v3.inventory) === 8, "marking the order paid takes stock 10 → 8");

// 5. Cart converted
const cart2 = (await payload.findByID({ collection: "carts", id: cartId, overrideAccess: true })) as any;
assert(cart2.status === "converted", "cart marked converted");

// 6. Stripe gated
console.log("providers:");
assert(getPaymentProvider("stripe")!.isConfigured() === false, "stripe not configured (no keys)");
assert(getPaymentProvider("manual")!.isConfigured() === true, "manual always available");

// cleanup
await payload.delete({ collection: "orders", id: result.orderId!, overrideAccess: true }).catch(() => {});
for (const p of pays.docs as any[]) await payload.delete({ collection: "payments", id: p.id, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "carts", id: cartId, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "product-variants", id: variant.id, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "products", id: product.id, overrideAccess: true }).catch(() => {});

console.log("\nALL COMMERCE CHECKS PASSED");
process.exit(0);
