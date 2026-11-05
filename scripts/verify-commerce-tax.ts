// Tax checks on SQLite. Run:
//   node --env-file=.env node_modules/.bin/payload run scripts/verify-commerce-tax.ts
import { getPayload } from "payload";
import config from "../src/payload.config";
import { createCart, addItem } from "../src/commerce/cart";
import { createOrderFromCart } from "../src/commerce/checkout";

/* eslint-disable @typescript-eslint/no-explicit-any */
function assert(c: boolean, m: string) {
  if (!c) throw new Error("ASSERT FAILED: " + m);
  console.log("  ✓ " + m);
}

const payload = await getPayload({ config });
const tag = Date.now().toString(36);

// 13% Ontario tax on subtotal.
const rate = (await payload.create({
  collection: "tax-rates",
  overrideAccess: true,
  data: { label: "ON HST", rateBps: 1300, country: "CA", region: "Ontario", base: "subtotal", active: true, sortOrder: 0 } as any,
})) as any;

const product = (await payload.create({ collection: "products", overrideAccess: true, data: { title: "Tax Spirit", slug: "tax-" + tag, status: "active", basePrice: 5995 } as any })) as any;
const variant = (await payload.create({ collection: "product-variants", overrideAccess: true, data: { product: product.id, sku: "TAX-" + tag, label: "750ml", price: 5995, inventory: null } as any })) as any;

// Ontario → 13% of 5995 = 779.35 → 779.
const cart1 = await createCart(payload);
await addItem(payload, cart1, variant.id, 1);
const r1 = await createOrderFromCart(payload, { cartId: cart1, customer: { name: "Tax A", email: "taxa@example.com" }, address: { country: "CA", region: "Ontario" }, providerName: "manual" });
const o1 = (await payload.findByID({ collection: "orders", id: r1.orderId!, overrideAccess: true })) as any;
console.log("tax (Ontario):");
assert(Number(o1.tax) === 779, "tax = round(5995 × 13%) = 779");
assert(Number(o1.total) === Number(o1.subtotal) + Number(o1.shipping) + Number(o1.tax), "total = subtotal + shipping + tax");

// A region with no rate → tax 0.
const cart2 = await createCart(payload);
await addItem(payload, cart2, variant.id, 1);
const r2 = await createOrderFromCart(payload, { cartId: cart2, customer: { name: "Tax B", email: "taxb@example.com" }, address: { country: "CA", region: "Alberta" }, providerName: "manual" });
const o2 = (await payload.findByID({ collection: "orders", id: r2.orderId!, overrideAccess: true })) as any;
console.log("tax (no matching region):");
assert(Number(o2.tax) === 0, "no rate for Alberta → tax 0");

// cleanup
for (const id of [r1.orderId!, r2.orderId!]) {
  const pays = await payload.find({ collection: "payments", where: { order: { equals: id } }, overrideAccess: true });
  for (const p of pays.docs as any[]) await payload.delete({ collection: "payments", id: p.id, overrideAccess: true }).catch(() => {});
  await payload.delete({ collection: "orders", id, overrideAccess: true }).catch(() => {});
}
await payload.delete({ collection: "tax-rates", id: rate.id, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "product-variants", id: variant.id, overrideAccess: true }).catch(() => {});
await payload.delete({ collection: "products", id: product.id, overrideAccess: true }).catch(() => {});

console.log("\nALL TAX CHECKS PASSED");
process.exit(0);
