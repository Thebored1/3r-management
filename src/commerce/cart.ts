import type { Payload } from "payload";
import { DEFAULT_CURRENCY, lineTotal, sumCents } from "./pricing";
import { LIMITS } from "./validate";

// Server-side cart operations. Callers pass a cartId (from the `cart_id` cookie —
// the endpoints own the cookie). Prices are always taken from the variant in the
// DB, never trusted from the client. All writes use overrideAccess (the Carts
// collection denies public writes).

/* eslint-disable @typescript-eslint/no-explicit-any */

interface RawItem {
  variant: string | number;
  quantity: number;
  unitPrice: number;
}

const normalizeItems = (items: unknown): RawItem[] =>
  Array.isArray(items)
    ? items
        .map((i: any) => ({ variant: i?.variant?.id ?? i?.variant, quantity: Number(i?.quantity) || 0, unitPrice: Number(i?.unitPrice) || 0 }))
        .filter((i) => i.variant != null && i.quantity > 0)
    : [];

async function save(payload: Payload, cartId: string | number, items: RawItem[]): Promise<void> {
  await payload.update({ collection: "carts", id: cartId, overrideAccess: true, data: { items } as any });
}

/** Price and stock of a SELLABLE variant — one whose product is Active — else null. */
async function variantInfo(
  payload: Payload,
  variantId: string | number,
): Promise<{ price: number; inventory: number | null } | null> {
  try {
    const v = (await payload.findByID({ collection: "product-variants", id: variantId, overrideAccess: true, depth: 1 })) as any;
    if (!isSellable(v)) return null;
    return { price: Number(v.price) || 0, inventory: v.inventory == null ? null : Number(v.inventory) };
  } catch {
    return null;
  }
}

/** A variant (fetched with depth ≥ 1) can be sold only while its product is Active. */
export function isSellable(variant: any): boolean {
  return Boolean(variant?.product && typeof variant.product === "object" && variant.product.status === "active");
}

export async function createCart(payload: Payload, currency = DEFAULT_CURRENCY): Promise<string> {
  const c = await payload.create({ collection: "carts", overrideAccess: true, data: { status: "open", currency, items: [] } as any });
  return String(c.id);
}

/** An OPEN cart by id. A converted (checked-out) or abandoned cart is never reused. */
export async function getCartDoc(payload: Payload, cartId?: string | null): Promise<any | null> {
  if (!cartId) return null;
  try {
    const cart = (await payload.findByID({ collection: "carts", id: cartId, overrideAccess: true, depth: 0 })) as any;
    return cart?.status === "open" ? cart : null;
  } catch {
    return null;
  }
}

export async function addItem(payload: Payload, cartId: string, variantId: string | number, qty: number): Promise<void> {
  const cart = await getCartDoc(payload, cartId);
  if (!cart) throw new Error("Cart not found");
  const vp = await variantInfo(payload, variantId);
  if (!vp) throw new Error("Unknown variant");
  const items = normalizeItems(cart.items);
  const existing = items.find((i) => String(i.variant) === String(variantId));
  const newQty = (existing?.quantity ?? 0) + Math.max(1, Math.round(qty));
  if (!Number.isInteger(newQty) || newQty > LIMITS.maxQuantity) throw new Error(`At most ${LIMITS.maxQuantity} of an item per order`);
  if (!existing && items.length >= LIMITS.maxLines) throw new Error("Your cart is full");
  if (vp.inventory != null && newQty > vp.inventory) throw new Error("Not enough stock");
  if (existing) {
    existing.quantity = newQty;
    existing.unitPrice = vp.price;
  } else {
    items.push({ variant: variantId, quantity: newQty, unitPrice: vp.price });
  }
  await save(payload, cartId, items);
}

export async function setItemQuantity(payload: Payload, cartId: string, variantId: string | number, qty: number): Promise<void> {
  const cart = await getCartDoc(payload, cartId);
  if (!cart) throw new Error("Cart not found");
  let items = normalizeItems(cart.items);
  const q = Math.round(qty);
  if (!Number.isInteger(q) || q > LIMITS.maxQuantity) throw new Error(`At most ${LIMITS.maxQuantity} of an item per order`);
  if (q <= 0) {
    items = items.filter((i) => String(i.variant) !== String(variantId));
  } else {
    const vp = await variantInfo(payload, variantId);
    if (!vp) throw new Error("Unknown variant");
    if (vp.inventory != null && q > vp.inventory) throw new Error("Not enough stock");
    const it = items.find((i) => String(i.variant) === String(variantId));
    if (it) {
      it.quantity = q;
      it.unitPrice = vp.price;
    } else {
      if (items.length >= LIMITS.maxLines) throw new Error("Your cart is full");
      items.push({ variant: variantId, quantity: q, unitPrice: vp.price });
    }
  }
  await save(payload, cartId, items);
}

export async function removeItem(payload: Payload, cartId: string, variantId: string | number): Promise<void> {
  const cart = await getCartDoc(payload, cartId);
  if (!cart) return;
  const items = normalizeItems(cart.items).filter((i) => String(i.variant) !== String(variantId));
  await save(payload, cartId, items);
}

export interface CartLine {
  variantId: string;
  productTitle: string;
  sku: string;
  label: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface CartView {
  id: string;
  currency: string;
  lines: CartLine[];
  subtotal: number;
  itemCount: number;
}

export async function cartView(payload: Payload, cartId?: string | null): Promise<CartView | null> {
  const cart = await getCartDoc(payload, cartId);
  if (!cart) return null;
  const items = normalizeItems(cart.items);
  const lines: CartLine[] = [];
  for (const it of items) {
    const v = (await payload
      .findByID({ collection: "product-variants", id: it.variant, overrideAccess: true, depth: 1 })
      .catch(() => null)) as any;
    if (!v) continue;
    const product = v.product && typeof v.product === "object" ? v.product : null;
    lines.push({
      variantId: String(it.variant),
      productTitle: String(product?.title ?? ""),
      sku: String(v.sku ?? ""),
      label: String(v.label ?? ""),
      unitPrice: Number(it.unitPrice),
      quantity: it.quantity,
      lineTotal: lineTotal(it.unitPrice, it.quantity),
    });
  }
  const subtotal = sumCents(lines.map((l) => l.lineTotal));
  return {
    id: String(cart.id),
    currency: String(cart.currency || DEFAULT_CURRENCY),
    lines,
    subtotal,
    itemCount: lines.reduce((a, l) => a + l.quantity, 0),
  };
}
