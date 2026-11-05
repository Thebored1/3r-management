// Abuse and race checks for the commerce core on SQLite (no external services):
// stock follows payment, concurrent payers cannot oversell, and an unpaid order
// cannot drain stock. Run:
//   node --env-file=.env node_modules/.bin/payload run scripts/verify-commerce-hardening.ts
import { getPayload } from "payload";
import config from "../src/payload.config";
import { createCart, addItem } from "../src/commerce/cart";
import { createOrderFromCart } from "../src/commerce/checkout";
import { takeStock } from "../src/commerce/db";

/* eslint-disable @typescript-eslint/no-explicit-any */
let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) failures++;
  console.log(`  ${cond ? "✓" : "✗ FAILED:"} ${msg}`);
}

const payload = await getPayload({ config });
const tag = Date.now().toString(36);
const created: { collection: string; id: any }[] = [];
const track = <T extends { id: any }>(collection: string, doc: T) => (created.push({ collection, id: doc.id }), doc);

const product = track("products", (await payload.create({ collection: "products", overrideAccess: true, data: { title: "Hardening", slug: "hard-" + tag, status: "active" } as any })) as any);
const mkVariant = async (sku: string, inventory: number | null, price = 1000) =>
  track("product-variants", (await payload.create({ collection: "product-variants", overrideAccess: true, data: { product: product.id, sku: `${sku}-${tag}`, price, inventory } as any })) as any);
const stock = async (id: any) => Number(((await payload.findByID({ collection: "product-variants", id, overrideAccess: true })) as any).inventory);
const order = async (variantId: any, qty: number, email = "buyer@example.com") => {
  const cartId = await createCart(payload);
  await addItem(payload, cartId, variantId, qty);
  const r = await createOrderFromCart(payload, { cartId, customer: { name: "Buyer", email }, providerName: "manual" });
  if (r.ok) created.push({ collection: "orders", id: r.orderId });
  return r;
};

// ---------------------------------------------------------------- #2 drain
console.log("unpaid orders cannot drain stock (#2):");
{
  const v = await mkVariant("DRAIN", 5);
  const results = await Promise.all(Array.from({ length: 10 }, () => order(v.id, 5)));
  assert(results.every((r) => r.ok), "10 unpaid orders for the full stock are accepted");
  assert((await stock(v.id)) === 5, "stock untouched by unpaid orders (still 5)");
}

// ---------------------------------------------------------------- #6 races
console.log("atomic stock moves (#6):");
{
  const v = await mkVariant("RACE", 10);
  const out = await Promise.all(Array.from({ length: 40 }, () => takeStock(payload, v.id, 1)));
  assert(out.filter((r) => r === "taken").length === 10, "40 concurrent takes of 1 on stock 10 → exactly 10 succeed");
  assert((await stock(v.id)) === 0, "stock ends at exactly 0 (no lost updates, never negative)");

  const u = await mkVariant("UNTRACKED", null);
  assert((await takeStock(payload, u.id, 1000)) === "untracked", "untracked variant is always available and unchanged");
}
{
  const v = await mkVariant("LAST", 1);
  const [a, b] = [await order(v.id, 1, "a@example.com"), await order(v.id, 1, "b@example.com")];
  await Promise.all(
    [a, b].map((r) => payload.update({ collection: "orders", id: r.orderId!, overrideAccess: true, data: { status: "paid" } as any })),
  );
  const docs = await Promise.all([a, b].map((r) => payload.findByID({ collection: "orders", id: r.orderId!, overrideAccess: true }) as any));
  assert(docs.filter((d: any) => d.stockCommitted).length === 1, "two orders paid at once for the last unit → exactly one takes it");
  const loser = docs.find((d: any) => !d.stockCommitted) as any;
  assert(Boolean(loser?.stockShortfall), `the other is flagged: "${loser?.stockShortfall}"`);
  assert((await stock(v.id)) === 0, "stock is 0, not negative and not clamped");

  await payload.update({ collection: "product-variants", id: v.id, overrideAccess: true, data: { inventory: 1 } as any });
  await payload.update({ collection: "orders", id: loser.id, overrideAccess: true, data: { notes: "restocked" } as any });
  const retried = (await payload.findByID({ collection: "orders", id: loser.id, overrideAccess: true })) as any;
  assert(retried.stockCommitted === true && !retried.stockShortfall, "after restocking, re-saving the flagged order takes stock and clears the flag");
  assert((await stock(v.id)) === 0, "restocked unit consumed (0)");
}

// ---------------------------------------------------------------- #3 carts
console.log("a cart checks out once (#3):");
{
  const v = await mkVariant("ONCE", null);
  const cartId = await createCart(payload);
  await addItem(payload, cartId, v.id, 1);
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () => createOrderFromCart(payload, { cartId, customer: { name: "Dup", email: "dup@example.com" }, providerName: "manual" })),
  );
  const ok = attempts.filter((r) => r.ok);
  ok.forEach((r) => created.push({ collection: "orders", id: r.orderId }));
  assert(ok.length === 1, `5 simultaneous checkouts of one cart → exactly 1 order (got ${ok.length})`);
  assert(attempts.filter((r) => !r.ok).every((r) => /already been checked out/.test(r.error ?? "")), "the other 4 are told the cart was already checked out");
  const replay = await createOrderFromCart(payload, { cartId, customer: { name: "Dup", email: "dup@example.com" }, providerName: "manual" });
  assert(!replay.ok, "replaying the cart id later is refused");
  const edit = await addItem(payload, cartId, v.id, 1).then(() => "edited", (e) => (e as Error).message);
  assert(edit === "Cart not found", "a checked-out cart cannot be edited");

  const cart2 = await createCart(payload);
  await addItem(payload, cart2, v.id, 1);
  const failed = await createOrderFromCart(payload, { cartId: cart2, customer: { name: "Bad", email: "not-an-email" }, providerName: "manual" }).then(
    () => "no error",
    () => "threw",
  );
  const after = (await payload.findByID({ collection: "carts", id: cart2, overrideAccess: true })) as any;
  assert(failed === "threw" && after.status === "open", "if order creation fails after the claim, the cart is handed back (open)");
}

// ---------------------------------------------------------------- #5 drafts
console.log("draft products stay private and unsellable (#5):");
{
  const draft = track("products", (await payload.create({ collection: "products", overrideAccess: true, data: { title: "Secret", slug: "secret-" + tag, status: "draft" } as any })) as any);
  const dv = track("product-variants", (await payload.create({ collection: "product-variants", overrideAccess: true, data: { product: draft.id, sku: "SECRET-" + tag, price: 100, inventory: 5 } as any })) as any);
  const av = await mkVariant("OPEN", 5);

  // overrideAccess:false with no user = what the public REST/GraphQL API gets.
  const pub = { overrideAccess: false, limit: 500 } as const;
  const pubProducts = (await payload.find({ collection: "products", ...pub })).docs as any[];
  assert(!pubProducts.some((p) => p.id === draft.id) && pubProducts.some((p) => p.id === product.id), "public product list shows the active product, not the draft");
  assert(pubProducts.every((p) => p.status === "active"), "every publicly readable product is active");
  const pubVariants = (await payload.find({ collection: "product-variants", ...pub })).docs as any[];
  assert(!pubVariants.some((x) => x.id === dv.id) && pubVariants.some((x) => x.id === av.id), "public variant list hides the draft product's variant");
  const direct = await payload.findByID({ collection: "product-variants", id: dv.id, overrideAccess: false }).then(() => "readable", () => "denied");
  assert(direct === "denied", "the draft variant cannot be read by id either");

  const cartId = await createCart(payload);
  const add = await addItem(payload, cartId, dv.id, 1).then(() => "added", (e) => (e as Error).message);
  assert(add === "Unknown variant", "a draft product's variant cannot be added to a cart");

  await addItem(payload, cartId, av.id, 1);
  await payload.update({ collection: "products", id: product.id, overrideAccess: true, data: { status: "archived" } as any });
  const r = await createOrderFromCart(payload, { cartId, customer: { name: "Late", email: "late@example.com" }, providerName: "manual" });
  assert(!r.ok && /no longer available/.test(r.error ?? ""), "checkout refuses an item whose product was unpublished after it was added");
  await payload.update({ collection: "products", id: product.id, overrideAccess: true, data: { status: "active" } as any });
}

// ---------------------------------------------------------------- control
console.log("control — the previous read-then-write decrement under the same race:");
{
  const v = await mkVariant("CONTROL", 10);
  const oldDecrement = async (id: any, qty: number) => {
    const cur = (await payload.findByID({ collection: "product-variants", id, overrideAccess: true, depth: 0 })) as any;
    await payload.update({ collection: "product-variants", id, overrideAccess: true, data: { inventory: Math.max(0, Number(cur.inventory) - qty) } as any });
  };
  await Promise.all(Array.from({ length: 40 }, () => oldDecrement(v.id, 1).catch(() => {})));
  console.log(`    40 concurrent decrements of 1 on stock 10 left stock at ${await stock(v.id)} and every one "succeeded" (40 sold from 10)`);
}

// ---------------------------------------------------------------- cleanup
for (const { collection, id } of created.reverse()) {
  if (collection === "orders") {
    const pays = await payload.find({ collection: "payments", where: { order: { equals: id } }, overrideAccess: true });
    for (const p of pays.docs as any[]) await payload.delete({ collection: "payments", id: p.id, overrideAccess: true }).catch(() => {});
  }
  await payload.delete({ collection: collection as any, id, overrideAccess: true }).catch(() => {});
}

console.log(failures ? `\n${failures} HARDENING CHECK(S) FAILED` : "\nALL HARDENING CHECKS PASSED");
process.exit(failures ? 1 : 0);
