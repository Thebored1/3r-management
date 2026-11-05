# Commerce E3b — tax (detailed plan)

Write-first plan. Extends E3 (shipping applied to totals). Adds configurable tax
so an order's total is subtotal + shipping + tax. SQLite-verifiable.

## Goal / done

- A `tax-rates` collection + a resolver that computes tax for an order (by
  country/region, on a chosen base), added to the order total at checkout.
- Order gains a `tax` field; the total math becomes subtotal + shipping + tax.
- Confirmation emails show a tax line.
- Build + tests green; a `payload run` script proves: rate 13% on subtotal → order
  tax = round(subtotal × 0.13); no matching rate → tax 0.

## Collection `tax-rates`

Fields: `label` (text), `rateBps` (number — basis points, e.g. 1300 = 13%),
`country` (text), `region` (text, optional — matches shippingAddress.region),
`base` (select: `subtotal` | `subtotal_plus_shipping`, default `subtotal`),
`active` (checkbox), `sortOrder` (number). Admin group "Commerce". Read public;
write editors.

## Resolver `src/commerce/tax.ts`

`resolveTax(payload, { country, region, subtotalCents, shippingCents }) → {
taxCents, label }`:
- Load active rates by `sortOrder`.
- Match: rate.country empty or === country; rate.region empty or === region.
- First match: `base` selects subtotal or subtotal+shipping; `taxCents =
  Math.round(base × rateBps / 10000)`.
- No match → `{ taxCents: 0, label: "" }` (fail open — most catalogues price
  tax-inclusive or handle it externally; a "require tax" flag can come later).

## Wire into checkout

`createOrderFromCart`: after shipping, `const { taxCents } = await resolveTax(...)`;
`total = subtotal + shipping + taxCents`; set `tax` on the order; the payment
provider charges the new total; the email data includes `tax`.

## Order + email

- Order field `tax` (number, cents, readOnly).
- `email.ts` OrderEmailData gains `tax`; templates add a Tax line between Shipping
  and Total.

## Verification `scripts/verify-commerce-tax.ts`

- Seed a 13% ON rate on `subtotal`. Checkout a $59.95 cart with region "Ontario" →
  tax 779 (round(5995 × 0.13)); total = 5995 + shipping + 779.
- Checkout with a region that has no rate → tax 0.

## Risks

- **Rounding** — round once at the order level (round(base × bps/10000)); do not
  round per line, to avoid off-by-a-cent.
- **Base choice** — `subtotal_plus_shipping` matters where shipping is taxable;
  make it explicit per rate.
- **Compound taxes** (GST+PST) — out of scope; the first-match model handles a
  single combined rate. A multi-rate sum can be added later.
