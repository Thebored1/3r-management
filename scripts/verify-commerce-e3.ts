// E3 checks on SQLite: shipping applied to totals, confirmation emailed (logged),
// stock taken on payment and restored on cancel. Run:
//   node --env-file=.env node_modules/.bin/payload run scripts/verify-commerce-e3.ts
import { getPayload } from "payload";
import config from "../src/payload.config";
import { createCart, addItem } from "../src/commerce/cart";
import { createOrderFromCart } from "../src/commerce/checkout";

/* eslint-disable @typescript-eslint/no-explicit-any */
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error("ASSERT FAILED: " + msg);
  console.log("  ✓ " + msg);
}

const payload = await getPayload({ config });
const tag = Date.now().toString(36);

// Shipping rate: $12 flat, free over $150.
await payload.create({
  collection: "shipping-rates",
  overrideAccess: true,
  data: { label: "Standard", amount: 1200, currency: "cad", minSubtotal: 0, freeOverSubtotal: 15000, active: true, sortOrder: 0 } as any,
});

// Product + variant, stock 20.
const product = (await payload.create({ collection: "products", overrideAccess: true, data: { title: "E3 Spirit", slug: "e3-" + tag, status: "active", basePrice: 5995 } as any })) as any;
const variant = (await payload.create({ collection: "product-variants", overrideAccess: true, data: { product: product.id, sku: "E3-" + tag, label: "750ml", price: 5995, inventory: 20 } as any })) as any;

// 1. One item ($59.95) → shipping $12, total $71.95.
const cart1 = await createCart(payload);
await addItem(payload, cart1, variant.id, 1);
const r1 = await createOrderFromCart(payload, { cartId: cart1, customer: { name: "Ship Test", email: "ship@example.com" }, address: { country: "CA" }, providerName: "manual" });
console.log("shipping (under threshold):");
assert(r1.ok && r1.total === 7195, "total = subtotal 5995 + shipping 1200 = 7195");
const o1 = (await payload.findByID({ collection: "orders", id: r1.orderId!, overrideAccess: true })) as any;
assert(Number(o1.shipping) === 1200, "order.shipping = 1200");
assert(!!o1.emailedAt, "confirmation emailed (emailedAt set)");

// 2. Three items ($179.85 > $150) → free shipping.
const cart2 = await createCart(payload);
await addItem(payload, cart2, variant.id, 3);
const r2 = await createOrderFromCart(payload, { cartId: cart2, customer: { name: "Free Ship", email: "free@example.com" }, address: { country: "CA" }, providerName: "manual" });
console.log("shipping (over threshold):");
assert(r2.ok && r2.total === 17985, "free shipping over $150 → total = subtotal 17985");

// 3. Inventory follows payment: two unpaid orders hold nothing (still 20); paying
// both takes 1 + 3 → 16.
const stock = async () => Number(((await payload.findByID({ collection: "product-variants", id: variant.id, overrideAccess: true })) as any).inventory);
console.log("inventory:");
assert((await stock()) === 20, "unpaid orders take no stock (still 20)");
await payload.update({ collection: "orders", id: r1.orderId!, overrideAccess: true, data: { status: "paid" } as any });
await payload.update({ collection: "orders", id: r2.orderId!, overrideAccess: true, data: { status: "paid" } as any });
assert((await stock()) === 16, "paying both takes 1 + 3 → 16");
await payload.update({ collection: "orders", id: r2.orderId!, overrideAccess: true, data: { status: "fulfilled" } as any });
assert((await stock()) === 16, "paid → fulfilled does not take stock again (still 16)");

// 4. Cancel paid order 1 → restore 1 unit → 17; stockRestored true; idempotent.
await payload.update({ collection: "orders", id: r1.orderId!, overrideAccess: true, data: { status: "cancelled" } as any });
assert((await stock()) === 17, "cancel restored 1 unit → 17");
const o1c = (await payload.findByID({ collection: "orders", id: r1.orderId!, overrideAccess: true })) as any;
assert(o1c.stockRestored === true && o1c.stockCommitted === false, "order.stockRestored = true, stockCommitted = false");
await payload.update({ collection: "orders", id: r1.orderId!, overrideAccess: true, data: { status: "cancelled" } as any });
assert((await stock()) === 17, "re-cancel does not double-restore (still 17)");

// cleanup
for (const id of [r1.orderId!, r2.orderId!]) {
  const pays = await payload.find({ collection: "payments", where: { order: { equals: id } }, overrideAccess: true });
  for (const p of pays.docs as any[]) await payload.delete({ collection: "payments", id: p.id, overrideAccess: true }).catch(() => {});
  await payload.delete({ collection: "orders", id, overrideAccess: true }).catch(() => {});
}
await payload.delete({ collection: "product-variants", id: variant.id, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "products", id: product.id, overrideAccess: true }).catch(() => {});

console.log("\nALL E3 CHECKS PASSED");
process.exit(0);
