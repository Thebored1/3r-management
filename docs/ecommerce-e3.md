# Commerce E3 — order emails, shipping, inventory lifecycle (detailed plan)

**Write-first plan** (per project process): this document is the full spec; the
implementation follows it exactly. Depends on E1 (core) + E2 (blocks), both merged.
Verifiable end-to-end on SQLite via `payload run` (email uses the config's
nodemailer `jsonTransport` in dev, so a "sent" mail is logged, not networked).

## Goals / definition of done

1. **Order confirmation emails** — on order creation the buyer gets a branded
   confirmation and the merchant gets an internal notification. Best-effort: an
   email failure never fails the order (the order is already saved).
2. **Shipping** — a `shipping-rates` collection + a resolver that picks a rate for
   an order (by country/subtotal threshold), added to the order total at checkout.
3. **Inventory lifecycle** — stock is reserved at order creation (already), and
   **restored** when an order is cancelled; guarded so it happens once.
4. Build green; unit tests green; a `payload run` script shows: checkout →
   shipping applied → total = subtotal + shipping → confirmation "sent" (logged);
   cancel → stock restored.

## 1. Order emails

### Design
- A reusable mailer `src/commerce/email.ts` with two pure template functions
  (`orderConfirmationEmail(order)`, `orderNotificationEmail(order)`) returning
  `{ subject, text, html }`, and a `sendOrderEmails(payload, order)` that calls
  `payload.sendEmail(...)` twice (buyer + `ORDER_NOTIFY_TO`/`EMAIL_FROM`).
- Called from `checkout.ts` **after** the order + payment rows are written, wrapped
  in try/catch → logged via `payload.logger`, never thrown.
- Content: order number, line items (title × qty, line totals), subtotal, shipping,
  total (all via `formatMoney`), shipping address, and payment state
  (paid vs "awaiting — we'll confirm payment").

### Env
- `ORDER_NOTIFY_TO` (merchant inbox; falls back to `EMAIL_FROM`).
- Reuses the existing `EMAIL_FROM` / `SMTP_*` wiring in `payload.config.ts`.

### Verification
- `payload run`: create an order via `createOrderFromCart`; assert the confirmation
  is attempted (spy/log) and the order has an `emailedAt` timestamp set.

## 2. Shipping

### Collection `shipping-rates`
Fields: `label` (text), `amount` (number, cents), `currency` (text, default cad),
`countries` (array of `{ code }`; empty = any), `minSubtotal` (number cents,
default 0), `freeOverSubtotal` (number cents, nullable → free above this),
`active` (checkbox), `sortOrder` (number). Admin group "Commerce". Read = public;
write = editors.

### Resolver `src/commerce/shipping.ts`
`resolveShipping(payload, { country, subtotalCents, currency }) → { amountCents,
label }`:
- Load active rates ordered by `sortOrder`.
- Filter to rates whose `countries` is empty or includes `country`, and whose
  `minSubtotal <= subtotal`.
- Pick the first match; if its `freeOverSubtotal != null && subtotal >=
  freeOverSubtotal` → amount 0.
- No match → `{ amountCents: 0, label: "" }` (free/unset — fail open, documented).

### Wire into checkout
`createOrderFromCart` calls `resolveShipping` after computing `subtotal`, sets
`shipping` on the order, `total = subtotal + shipping`, and passes `total` to the
payment provider. The Order collection already has `shipping`.

### Verification
- Seed a rate (e.g. $12 flat, free over $150). `payload run`: checkout a $59.95
  cart → shipping 1200, total 7195; checkout a >$150 cart → shipping 0.

## 3. Inventory lifecycle

- **Reserve** at order creation — already done (`decrementInventory`).
- **Restore on cancel** — an `afterChange` hook on `orders`: when `status`
  transitions to `cancelled` (and a `stockRestored` flag is not yet set), add each
  line item's quantity back to its tracked variant, then set `stockRestored: true`
  (idempotent). Add `stockRestored` (checkbox, admin-hidden) to the Order collection.
- `src/commerce/inventory.ts` gains `restoreInventory(payload, lines)`.

### Verification
- `payload run`: create order (stock 20→18), set status "cancelled" → stock 18→20,
  `stockRestored` true; set cancelled again → no double-restore.

## Migrations / schema

- New collection `shipping-rates` + Order field `stockRestored` + Order field
  `emailedAt` (date, admin-readOnly). On SQLite (dev) push handles it; document
  that a committed migration is generated for Postgres hosts.

## Build order

1. `src/commerce/email.ts` (templates + sendOrderEmails); wire into checkout.
2. `collections/ShippingRates.ts` + register; `src/commerce/shipping.ts`; wire into
   checkout total.
3. Order fields `stockRestored` + `emailedAt`; `restoreInventory`; cancel hook.
4. `scripts/verify-commerce-e3.ts` covering all three; run on SQLite.
5. Build + unit tests; commit + push.

## Risks

- **Email best-effort** — never throw from the mailer into checkout.
- **Shipping fail-open** — no matching rate → free, logged; a stricter "block
  checkout if no rate" can be a flag later.
- **Cancel restore idempotency** — guarded by `stockRestored`; the hook must read
  the previous doc to detect the transition, not just the new status.
