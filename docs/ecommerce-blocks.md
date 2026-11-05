# Commerce E2 — storefront blocks (detailed plan)

Adds canvas blocks so a store composes visually. Depends on E1 (commerce core +
`/api/commerce/*`, already merged). Each block obeys the **four-place registration
guard** (see `tests/unit/registration.test.ts`), or it silently fails to mount or
render:

1. `src/blocks/manifest.ts` → `BLOCK_SCHEMA` (props, defaults, coercion)
2. `src/blocks/craft.tsx` → `resolver` (the editable Craft component) + `BLOCK_LIST`
   (the inserter, for top-level blocks)
3. `src/render/RenderTree.tsx` → `VIEWS` (the server-rendered view)
4. a kit component in `src/blocks/kit/*` with `.craft` config + a Settings panel

`manifest`, `resolver` and `VIEWS` must describe **exactly** the same set.

## Data flow

Views render server-side (synchronously) in `RenderTree`, so blocks that need live
data fetch it **client-side** from the E1 API — the same pattern the `Form` block
uses (a static view that mounts a client component, `FormClient`). Each commerce
block ships a `"use client"` component under `src/components/commerce/` that calls
`/api/commerce/*`; the block *view* renders a placeholder + mounts it.

## Blocks

### ProductGrid (top-level, in BLOCK_LIST)
- **Props:** `columns` (enum 2/3/4, default 3), `heading` (string, optional),
  `limit` (number, default 12), `style`.
- **Client:** `ProductGrid.tsx` — `GET /api/commerce/products`, renders a grid of
  cards (image, title, formatted price from the cheapest variant, an "Add"/"View"
  action). Links each card to a product page by slug (host app owns the route).
- **View:** shell + heading + the client grid.

### ProductDetail (top-level)
- **Props:** `slug` (string — which product; or `"auto"` to read the route slug via
  a data attribute the host page sets), `showDescription` (bool), `style`.
- **Client:** `ProductDetail.tsx` — `GET /api/commerce/products/:slug`, renders
  gallery + title + description + a variant selector + `AddToCart`.

### AddToCart (nested; usually inside ProductDetail)
- **Props:** `variantId` (string, optional — else taken from the ProductDetail
  selector via context), `label` (default "Add to cart"), `style`.
- **Client:** `AddToCart.tsx` — `POST /api/commerce/cart {op:"add",variant,quantity}`;
  quantity stepper; disabled when out of stock; toasts/updates a cart badge.

### CartSummary (top-level)
- **Props:** `style`, `emptyMessage`, `checkoutHref` (default "/checkout").
- **Client:** `CartSummary.tsx` — `GET /api/commerce/cart`; line list with
  quantity `set`/`remove` (`POST /cart`), subtotal, a checkout link.

### CheckoutForm (top-level)
- **Props:** `style`, `provider` (enum manual/stripe/auto, default auto),
  `successHref` (default "/order-confirmation").
- **Client:** `CheckoutForm.tsx` — customer + address fields → `POST
  /api/commerce/checkout`; on `manual` success, redirect to `successHref`; on
  `stripe`, mount Stripe Elements with the returned `clientSecret` (Stripe.js
  loaded lazily; only when a publishable key is present).

## Shared client infrastructure

- `src/components/commerce/api.ts` — thin fetch helpers + a tiny cart store
  (event-based) so a header cart badge and CartSummary stay in sync.
- `src/lib/commerce-format.ts` (client-safe) — re-export `formatMoney` from
  `src/commerce/pricing.ts` (that module is already client-safe: no server imports).

## Build order

1. Client infra (`components/commerce/api.ts`, cart store).
2. `ProductGrid` (simplest, read-only) end-to-end through all four registration
   places — proves the pattern + the registration test.
3. `AddToCart` + `ProductDetail` (the write path).
4. `CartSummary`, `CheckoutForm`.
5. Update `tests/unit/registration.test.ts` expectations; add a block-render test.

## Verification

- `npm run test` (registration guard passes with the new blocks).
- `npm run build` green.
- In a browser (real, not the sandbox pane — it can't run client JS): drop a
  ProductGrid + ProductDetail + CartSummary on a page, add to cart, checkout with
  the manual provider, confirm an order in the admin.

## Notes / risks

- **Registration drift** is the classic trap — do all four places per block and run
  the test.
- **Stripe Elements** in a block needs the publishable key and Stripe.js; keep it
  lazy and gated so a manual-only store ships nothing extra.
- Product **routes** (e.g. `/shop/[slug]`) belong to the host app, not the block;
  the blocks link by slug and the host site wires the route (step E4).
