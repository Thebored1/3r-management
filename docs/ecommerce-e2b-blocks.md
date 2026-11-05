# Commerce E2b — ProductDetail + standalone AddToCart blocks (detailed plan)

Write-first plan. Extends E2 (ProductGrid/CartSummary/CheckoutForm). Same
four-place registration guard (manifest → resolver → RenderTree VIEWS →
BLOCK_LIST) and the Form-block pattern (server-safe View mounts a client island;
editor shows a preview, published page renders live).

## Goal / done

Two more storefront blocks so a full product page composes on the canvas:
- **ProductDetail** — one product: gallery, title, description, variant selector,
  price, add-to-cart. Reads the product by slug.
- **AddToCart** — a standalone button bound to a variant id (for hand-placed
  layouts or inside a Card).
- Registration test stays green (blocks added to all four places); build green; a
  seeded page with ProductDetail renders (SSR shell + client hydrate).

## Data

- Reuses `src/components/commerce/api.ts` (fetchProduct-by-slug is new: add
  `fetchProduct(slug)` → `GET /api/commerce/products/:slug`).
- Variant selection lives in the ProductDetail client (local state); AddToCart
  posts the selected/props variant.

## Blocks

### ProductDetail
- **Manifest props:** `style`, `slug` (string — which product; `"auto"` reads the
  route slug from a `data-product-slug` attribute the host page sets, else empty),
  `showDescription` (boolean, default true).
- **Client `ProductDetailClient`:** on mount (non-preview) `fetchProduct(slug)`;
  render gallery (images[]), title, price of the selected variant, a variant
  `<select>` when >1 variant, and an inline add-to-cart. Preview shows a
  placeholder product.
- **View `ProductDetailView`** wraps it in style/measure like the others.
- **Kit `ProductDetail`** + `ProductDetailSettings` (TextInput slug, Toggle
  showDescription).

### AddToCart
- **Manifest props:** `style`, `variantId` (string), `label` (string, default
  "Add to cart").
- **Client** reuses the `AddButton` logic (extract from StorefrontGrid into
  `src/components/commerce/AddButton.tsx` and import in both).
- **View `AddToCartView`** + **Kit `AddToCart`** + settings (TextInput variantId,
  TextInput label).

## Registration (all four, per block)

1. `manifest.ts` BLOCK_SCHEMA: `ProductDetail`, `AddToCart`.
2. `kit/commerce.tsx`: components + `.craft` + settings.
3. `craft.tsx`: resolver entries + BLOCK_LIST entries (icons: `PackageSearch`,
   ` Plus`).
4. `render/RenderTree.tsx` VIEWS: `ProductDetail: ProductDetailView`,
   `AddToCart: AddToCartView`.

## Verification

- `npm run test` (registration guard passes with the two new blocks).
- `npm run build` green.
- Seed a product page (ProductDetail by slug) + render: SSR shows title +
  add-to-cart; on a real browser the variant selector + add work.

## Risks

- **`slug: "auto"`** needs the host page to expose the current slug; document the
  `data-product-slug` contract. For a fixed slug it just works.
- **AddButton extraction** must not change StorefrontGrid behaviour — keep the same
  props/markup.
