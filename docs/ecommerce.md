# nextblocks — native ecommerce

A reusable, headless-first commerce layer for the nextblocks starter: catalogue →
cart → checkout → orders → payments, built on Payload collections with a pluggable
payment provider. Every project built on nextblocks inherits it; a store works
out of the box with **manual (offline) payment**, and **Stripe** activates by
setting keys.

## Design principles

1. **Payment is pluggable** (same shape as an adapter registry): a `PaymentProvider`
   interface with a `manual` provider (always available — marks orders
   "awaiting payment", mirroring an enquiry/deposit flow) and a `stripe` reference
   adapter (activates when `STRIPE_SECRET_KEY` is set). No provider is hardcoded
   into the checkout.
2. **Server-authoritative pricing & stock.** The client never sends prices. The
   cart stores variant references + quantities; totals and stock are computed from
   the DB at add-to-cart and re-validated at checkout.
3. **Headless core first, blocks second.** The cart/checkout logic is plain server
   functions + endpoints, usable from any UI. Craft.js storefront blocks
   (ProductGrid, AddToCart, Cart, Checkout) are layered on top so stores compose on
   the canvas.
4. **Canonical collection names** (`products`, `orders`, …). A host app that already
   uses those names reconciles at integration time (documented per-app).
5. **SQLite-verifiable.** The default nextblocks DB is SQLite, so the whole flow is
   testable locally with no external services.

## Collections

- **products** — sellable product: title, slug, description, images (Media),
  status (draft/active), basePrice, plus SEO. A product has one or more variants.
- **productVariants** — SKU, option label (e.g. "750ml"), price (cents),
  inventory (nullable = untracked), weight, `product` (rel). Price lives on the
  variant; a single-variant product has one default variant.
- **carts** — server cart keyed by a `cart_id` cookie: `items` (array of
  {variant, quantity, unitPrice snapshot}), `status` (open/converted/abandoned),
  `currency`. Totals derived, not stored authoritatively.
- **orders** — created from a cart at checkout: customer (name/email/phone),
  shipping address, `items` (snapshotted line items), `subtotal`/`shipping`/`total`
  (cents), `currency`, `status` (pending/paid/fulfilled/cancelled/refunded),
  `paymentStatus`, `paymentProvider`, `email` confirmation state.
- **orderItems** — normalized line items (order rel, variant rel, title snapshot,
  unitPrice, quantity, lineTotal). (Or embedded array on order; start embedded for
  simplicity, normalize if reporting needs it.)
- **payments** — one per attempt: order rel, provider, provider intent/charge id,
  amount, currency, status (created/succeeded/failed/refunded), raw (json).

Money is stored as integer **cents** everywhere to avoid float error.

## lib/commerce

- `pricing.ts` — line/subtotal/total math in cents; currency formatting.
- `cart.ts` — `getOrCreateCart(cookie)`, `addItem`, `updateItem`, `removeItem`,
  `cartView` (populated with variant/product + computed totals). Cookie-keyed.
- `checkout.ts` — `createOrderFromCart(cart, customer, address, providerName)`:
  re-validates stock + reprices from the DB, creates the order (+ items), then
  asks the payment provider to start payment; returns `{ order, payment,
  clientAction? }` (e.g. a Stripe client secret) for the UI.
- `providers/` — `PaymentProvider` interface + `manual` + `stripe`. Registry with
  `isConfigured()` gating (mirrors the CRM outbox pattern).
- `inventory.ts` — decrement on payment success (guarded, only for tracked variants).

## Endpoints (Payload custom endpoints, under /api)

- `POST /api/commerce/cart` — add/update/remove (body: op, variant, qty). Sets the
  `cart_id` cookie. Returns the cart view.
- `GET /api/commerce/cart` — current cart view.
- `POST /api/commerce/checkout` — body: customer, address, provider. Creates the
  order + starts payment; returns order id + any client action.
- `POST /api/commerce/webhook/stripe` — verifies the signature, marks the order
  paid, decrements inventory, fires confirmation. Guarded by the webhook secret.

## Storefront blocks (Craft.js) — slice E2

`ProductGrid`, `ProductCard`, `ProductDetail` (with AddToCart), `CartSummary`,
`CheckoutForm`. Registered in the manifest/views/kit so a store is composed on the
canvas like any other page.

## Payment providers

- **manual** (always on): order created `pending` / `paymentStatus: awaiting`;
  the merchant confirms payment out of band (deposit, e-transfer, invoice). This
  is the out-of-the-box behaviour and matches a regulated/low-volume flow.
- **stripe** (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`): creates a
  PaymentIntent, returns the client secret; the webhook confirms and marks paid.

## Env

`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`
(client), `COMMERCE_CURRENCY` (default `cad`), `COMMERCE_DEFAULT_PROVIDER`
(`manual` | `stripe`).

## Build slices

- **E1 (this):** collections + pricing + cart + checkout + provider registry
  (manual + stripe adapter) + endpoints. Headless, SQLite-verified.
- **E2:** storefront blocks for the canvas.
- **E3:** inventory/shipping polish, order admin views, confirmation emails.
- **E4:** integrate into a host site (reconcile its existing `products`/`orders`
  names; wire the shop/checkout UI).

## Verification (E1)

On SQLite via `payload run` scripts: seed a product+variant → add to cart →
checkout with the `manual` provider → an order exists (server-priced) with a
`payments` row (`manual`, awaiting). Confirm the `stripe` provider reports
not-configured without keys. `npm run build` green.
