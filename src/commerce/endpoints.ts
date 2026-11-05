import type { Endpoint, PayloadRequest } from "payload";
import type { Product } from "@/payload-types";
import { addDataAndFileToRequest } from "payload";
import { cartView, createCart, getCartDoc, addItem, setItemQuantity, removeItem } from "./cart";
import { createOrderFromCart } from "./checkout";
import { signCartId, verifyCartToken } from "./cart-token";
import { verifyStripeSignature } from "./stripe-signature";
import { createRateLimiter, parseCartOp, parseCheckout } from "./validate";

/* eslint-disable @typescript-eslint/no-explicit-any */

const COOKIE = "cart_id";
const CART_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
// Browsers drop Secure cookies on plain-http localhost, so only in production.
const SECURE = process.env.NODE_ENV === "production" ? "; Secure" : "";

// Checkout sends a confirmation email to the address it is given, so an
// unthrottled endpoint is an email cannon. 10 per 10 minutes per client IP.
const allowCheckout = createRateLimiter(10, 10 * 60 * 1000);
const clientIp = (req: PayloadRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

/** The cart id from a signed `cart_id` cookie; null when absent or forged. */
function readCartId(req: PayloadRequest): string | null {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|; )cart_id=([^;]+)/);
  return m ? verifyCartToken(decodeURIComponent(m[1]), req.payload.secret) : null;
}

function jsonWithCart(req: PayloadRequest, body: unknown, cartId: string, status = 200): Response {
  const token = encodeURIComponent(signCartId(cartId, req.payload.secret));
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "set-cookie": `${COOKIE}=${token}; Path=/; Max-Age=${CART_MAX_AGE}; SameSite=Lax; HttpOnly${SECURE}`,
    },
  });
}

// GET /api/commerce/cart — current cart view.
export const cartGet: Endpoint = {
  path: "/commerce/cart",
  method: "get",
  handler: async (req: PayloadRequest) => {
    const id = readCartId(req);
    const view = id ? await cartView(req.payload, id) : null;
    return Response.json({ cart: view });
  },
};

// POST /api/commerce/cart — { op: add|set|remove, variant, quantity }.
export const cartPost: Endpoint = {
  path: "/commerce/cart",
  method: "post",
  handler: async (req: PayloadRequest) => {
    await addDataAndFileToRequest(req);
    const parsed = parseCartOp(req.data);
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
    const { op, variant, quantity } = parsed.value;
    let id = readCartId(req);
    // A checked-out cart is finished; start a fresh one rather than erroring.
    if (id && !(await getCartDoc(req.payload, id))) id = null;
    if (!id) id = await createCart(req.payload);
    try {
      if (op === "add") await addItem(req.payload, id, variant, quantity);
      else if (op === "set") await setItemQuantity(req.payload, id, variant, quantity);
      else await removeItem(req.payload, id, variant);
    } catch (e) {
      return jsonWithCart(req, { error: (e as Error).message }, id, 400);
    }
    const view = await cartView(req.payload, id);
    return jsonWithCart(req, { cart: view }, id);
  },
};

// POST /api/commerce/checkout — { customer, address, provider, notes }.
export const checkout: Endpoint = {
  path: "/commerce/checkout",
  method: "post",
  handler: async (req: PayloadRequest) => {
    if (!allowCheckout(clientIp(req))) {
      return Response.json({ ok: false, error: "Too many checkout attempts. Please try again in a few minutes." }, { status: 429 });
    }
    await addDataAndFileToRequest(req);
    const parsed = parseCheckout(req.data);
    if (!parsed.ok) return Response.json({ ok: false, error: parsed.error }, { status: 400 });
    const id = readCartId(req);
    if (!id) return Response.json({ ok: false, error: "No cart." }, { status: 400 });
    let result;
    try {
      result = await createOrderFromCart(req.payload, { cartId: id, ...parsed.value });
    } catch (err) {
      req.payload.logger.error({ err }, "[commerce] checkout failed");
      return Response.json({ ok: false, error: "Could not place the order. Please try again." }, { status: 500 });
    }
    const res = Response.json(result, { status: result.ok ? 200 : 400 });
    if (result.ok) res.headers.append("set-cookie", `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${SECURE}`);
    return res;
  },
};

// POST /api/commerce/webhook/stripe — confirm or fail a payment. Verifies the
// Stripe signature over the RAW body with STRIPE_WEBHOOK_SECRET (no SDK); inert
// unless the secret is set. Always answers 2xx once the signature is valid, so
// Stripe does not retry events this handler deliberately ignores.
export const stripeWebhook: Endpoint = {
  path: "/commerce/webhook/stripe",
  method: "post",
  handler: async (req: PayloadRequest) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) return Response.json({ error: "Stripe webhook not configured." }, { status: 501 });

    const raw = typeof (req as any).text === "function" ? await (req as any).text() : "";
    if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), secret)) {
      return Response.json({ error: "Invalid signature." }, { status: 400 });
    }
    let event: any;
    try {
      event = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Invalid payload." }, { status: 400 });
    }

    const type = event?.type;
    if (type !== "payment_intent.succeeded" && type !== "payment_intent.payment_failed") {
      return Response.json({ received: true, ignored: type ?? null });
    }
    const intent = event.data?.object ?? {};
    const orderId = intent.metadata?.orderId;
    const order = orderId
      ? ((await req.payload.findByID({ collection: "orders", id: orderId, overrideAccess: true }).catch(() => null)) as any)
      : null;
    if (!order) return Response.json({ received: true, ignored: "no matching order" });

    // The payment row(s) for this intent; rows written before the intent id was
    // known have no providerRef and belong to the same order.
    const pays = await req.payload.find({ collection: "payments", where: { order: { equals: order.id } }, overrideAccess: true });
    const rows = (pays.docs as any[]).filter((p) => !p.providerRef || p.providerRef === intent.id);
    const markPayments = (status: string) =>
      Promise.all(
        rows.map((p) =>
          req.payload
            .update({ collection: "payments", id: p.id, overrideAccess: true, data: { status, providerRef: intent.id, raw: intent } as any })
            .catch(() => {}),
        ),
      );

    if (order.paymentStatus === "paid") return Response.json({ received: true, duplicate: true });

    if (type === "payment_intent.payment_failed") {
      await markPayments("failed");
      await req.payload.update({ collection: "orders", id: order.id, overrideAccess: true, data: { paymentStatus: "failed" } as any });
      return Response.json({ received: true });
    }

    // Only a payment for exactly this order's total, in its currency, pays it.
    const received = Number(intent.amount_received ?? intent.amount);
    const sameCurrency = String(intent.currency ?? "").toLowerCase() === String(order.currency ?? "").toLowerCase();
    if (received !== Number(order.total) || !sameCurrency) {
      req.payload.logger.error(
        `[commerce] Stripe intent ${intent.id} paid ${received} ${intent.currency} but order ${order.orderNumber} is ${order.total} ${order.currency}; not marked paid`,
      );
      await markPayments("failed");
      return Response.json({ received: true, mismatch: true });
    }

    await markPayments("succeeded");
    // Marking the order paid is what takes its stock (Orders afterChange hook).
    await req.payload.update({ collection: "orders", id: order.id, overrideAccess: true, data: { status: "paid", paymentStatus: "paid" } as any });
    return Response.json({ received: true });
  },
};

/* eslint-enable @typescript-eslint/no-explicit-any */

// Shape a product doc + its variants into a storefront payload.
async function productPayload(payload: PayloadRequest["payload"], p: Product) {
  const variants = await payload.find({
    collection: "product-variants",
    where: { product: { equals: p.id } },
    overrideAccess: true,
    depth: 0,
    limit: 100,
  });
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    description: p.description ?? "",
    basePrice: p.basePrice ?? null,
    images: Array.isArray(p.images)
      ? p.images.map((im) => (im && typeof im === "object" ? im.url : null)).filter(Boolean)
      : [],
    variants: variants.docs.map((v) => ({
      id: v.id,
      sku: v.sku,
      label: v.label ?? "",
      price: v.price,
      inventory: v.inventory ?? null,
      inStock: v.inventory == null || Number(v.inventory) > 0,
    })),
  };
}

// GET /api/commerce/products — active catalogue with variants.
export const productsGet: Endpoint = {
  path: "/commerce/products",
  method: "get",
  handler: async (req: PayloadRequest) => {
    const { docs } = await req.payload.find({
      collection: "products",
      where: { status: { equals: "active" } },
      depth: 1,
      limit: 100,
      overrideAccess: true,
    });
    const products = [];
    for (const p of docs) products.push(await productPayload(req.payload, p));
    return Response.json({ products });
  },
};

// GET /api/commerce/products/:slug — one active product with variants.
export const productBySlug: Endpoint = {
  path: "/commerce/products/:slug",
  method: "get",
  handler: async (req: PayloadRequest) => {
    const slug = (req.routeParams?.slug as string) ?? "";
    const { docs } = await req.payload.find({
      collection: "products",
      where: { and: [{ slug: { equals: slug } }, { status: { equals: "active" } }] },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    });
    const doc = docs[0];
    if (!doc) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ product: await productPayload(req.payload, doc) });
  },
};

export const commerceEndpoints: Endpoint[] = [
  productsGet,
  productBySlug,
  cartGet,
  cartPost,
  checkout,
  stripeWebhook,
];
