import type { Payload } from "payload";
import crypto from "node:crypto";
import { cartView, isSellable } from "./cart";
import { getPaymentProvider, defaultProviderName } from "./providers";
import { DEFAULT_CURRENCY } from "./pricing";
import { resolveShipping } from "./shipping";
import { resolveTax } from "./tax";
import { transitionCart } from "./db";
import { sendOrderEmails } from "./email";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface CheckoutCustomer {
  name: string;
  email: string;
  phone?: string;
}

export interface CheckoutAddress {
  line1?: string;
  line2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
}

export interface CheckoutInput {
  cartId: string;
  customer: CheckoutCustomer;
  address?: CheckoutAddress;
  providerName?: string;
  notes?: string;
}

export interface CheckoutResult {
  ok: boolean;
  error?: string;
  orderId?: string | number;
  orderNumber?: string;
  total?: number;
  currency?: string;
  provider?: string;
  clientAction?: Record<string, unknown>;
}

/**
 * Human-ish order number: a time part for rough ordering plus a random part, so
 * two checkouts in the same millisecond cannot share a number.
 */
function makeOrderNumber(): string {
  return `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

/**
 * Turn a cart into an order: re-prices and re-checks stock from the DB (never the
 * client), snapshots line items, starts payment through the chosen
 * provider, records a payment row, and converts the cart. Returns the order plus
 * any client action the UI needs to complete payment.
 */
export async function createOrderFromCart(payload: Payload, input: CheckoutInput): Promise<CheckoutResult> {
  if (!input.customer?.email || !input.customer?.name) {
    return { ok: false, error: "Name and email are required." };
  }

  const view = await cartView(payload, input.cartId);
  if (!view || view.lines.length === 0) return { ok: false, error: "Your cart is empty." };

  // Re-price + re-check stock from the DB.
  const items: any[] = [];
  for (const line of view.lines) {
    const v = (await payload
      .findByID({ collection: "product-variants", id: line.variantId, overrideAccess: true, depth: 1 })
      .catch(() => null)) as any;
    if (!v || !isSellable(v)) return { ok: false, error: "An item in your cart is no longer available." };
    if (v.inventory != null && line.quantity > Number(v.inventory)) {
      return { ok: false, error: `Not enough stock for ${v.sku}.` };
    }
    const price = Number(v.price) || 0;
    const productTitle = v.product && typeof v.product === "object" ? String(v.product.title ?? "") : "";
    const title = productTitle ? `${productTitle}${v.label ? ` — ${v.label}` : ""}` : String(v.sku ?? "");
    items.push({
      variant: v.id, // native id type (relationship), not the stringified view id
      title,
      sku: String(v.sku ?? ""),
      unitPrice: price,
      quantity: line.quantity,
      lineTotal: price * line.quantity,
    });
  }

  const subtotal = items.reduce((a, i) => a + i.lineTotal, 0);
  const { amountCents: shipping } = await resolveShipping(payload, {
    country: input.address?.country,
    subtotalCents: subtotal,
  });
  const { taxCents: tax } = await resolveTax(payload, {
    country: input.address?.country,
    region: input.address?.region,
    subtotalCents: subtotal,
    shippingCents: shipping,
  });
  const total = subtotal + shipping + tax;
  if (![subtotal, shipping, tax, total].every((n) => Number.isSafeInteger(n) && n >= 0)) {
    return { ok: false, error: "This order total cannot be processed." };
  }
  const currency = view.currency || DEFAULT_CURRENCY;
  const orderNumber = makeOrderNumber();

  // Claim the cart in one conditional write before creating anything, so a
  // double-submitted form or a replayed cookie cannot turn one cart into two
  // orders. If anything below fails, the claim is handed back.
  if (!(await transitionCart(payload, input.cartId, "open", "converted"))) {
    return { ok: false, error: "This cart has already been checked out." };
  }
  try {
    return await placeOrder(payload, input, { items, subtotal, shipping, tax, total, currency, orderNumber });
  } catch (err) {
    await transitionCart(payload, input.cartId, "converted", "open").catch(() => {});
    throw err;
  }
}

interface Priced {
  items: any[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  currency: string;
  orderNumber: string;
}

async function placeOrder(
  payload: Payload,
  input: CheckoutInput,
  { items, subtotal, shipping, tax, total, currency, orderNumber }: Priced,
): Promise<CheckoutResult> {
  const order = (await payload.create({
    collection: "orders",
    overrideAccess: true,
    data: {
      orderNumber,
      status: "pending",
      paymentStatus: "awaiting",
      name: input.customer.name,
      email: input.customer.email,
      phone: input.customer.phone ?? null,
      shippingAddress: input.address ?? {},
      items,
      subtotal,
      shipping,
      tax,
      total,
      currency,
      notes: input.notes ?? null,
    } as any,
  })) as any;

  // No stock is taken here: it moves when the order is paid (Orders afterChange
  // hook), so an unpaid order cannot hold stock. The check above is advisory.

  // Choose + run the payment provider.
  const requested = input.providerName;
  const providerName =
    requested && getPaymentProvider(requested)?.isConfigured() ? requested : defaultProviderName();
  const provider = getPaymentProvider(providerName)!;
  const start = await provider.start({
    orderId: order.id,
    orderNumber,
    amountCents: total,
    currency,
    email: input.customer.email,
  });

  await payload.create({
    collection: "payments",
    overrideAccess: true,
    data: {
      order: order.id,
      provider: providerName,
      providerRef: start.providerRef ?? null,
      status: start.status === "succeeded" ? "succeeded" : start.ok ? "created" : "failed",
      amount: total,
      currency,
      raw: start.clientAction ?? { error: start.error ?? null },
    } as any,
  });

  const orderUpdate: any = { paymentProvider: providerName };
  if (start.status === "succeeded") {
    orderUpdate.status = "paid";
    orderUpdate.paymentStatus = "paid";
  }
  await payload.update({ collection: "orders", id: order.id, overrideAccess: true, data: orderUpdate });

  // Confirmation + notification emails (best-effort; never fails the order).
  await sendOrderEmails(payload, {
    orderNumber,
    name: input.customer.name,
    email: input.customer.email,
    currency,
    subtotal,
    shipping,
    tax,
    total,
    paymentStatus: orderUpdate.paymentStatus ?? "awaiting",
    items: items.map((i) => ({ title: i.title, quantity: i.quantity, lineTotal: i.lineTotal })),
    shippingAddress: input.address,
  });
  await payload.update({ collection: "orders", id: order.id, overrideAccess: true, data: { emailedAt: new Date().toISOString() } as any }).catch(() => {});

  return {
    ok: true,
    orderId: order.id,
    orderNumber,
    total,
    currency,
    provider: providerName,
    clientAction: start.clientAction,
  };
}
