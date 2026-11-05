# Commerce — Stripe activation + live test (detailed plan)

Write-first plan. The Stripe **provider adapter** (PaymentIntent) and **webhook**
(signature-verified) already exist (E1); they are inert until keys are set and have
not been exercised against Stripe. This plan activates and tests them, and adds the
front-end that confirms a card payment.

**Blocked on:** Stripe **test** keys (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
`STRIPE_PUBLISHABLE_KEY`). Nothing below runs without them.

## Goal / done

- Choosing the `stripe` provider at checkout creates a PaymentIntent, the buyer
  confirms the card with Stripe Elements, the webhook marks the order paid and the
  payment succeeded, and inventory stays reserved.
- Verified in Stripe **test mode** with test cards (success `4242…`, decline
  `4000…0002`, auth-required `4000…3155`).

## Steps

1. **Env** — set the three keys. Set `COMMERCE_DEFAULT_PROVIDER=stripe` to make
   card the default, or leave `auto` (picks stripe when configured).
2. **Front-end (CheckoutForm block + the host site's checkout client)** — when
   `checkout()` returns `clientAction.provider === "stripe"`:
   - Lazy-load `@stripe/stripe-js` with the publishable key (only when a key is
     present, so a manual-only store ships nothing).
   - Mount Payment Element with `clientAction.clientSecret`; on submit call
     `stripe.confirmPayment({ return_url: successHref })`.
   - The `return_url` lands on the confirmation page; the **webhook** is the source
     of truth for "paid".
3. **Webhook** — expose `POST /api/commerce/webhook/stripe` to Stripe (dashboard or
   `stripe listen --forward-to localhost:3000/api/commerce/webhook/stripe`). It
   verifies the signature over the raw body (already implemented) and, on
   `payment_intent.succeeded`, sets the order paid + payment succeeded.
4. **Confirmation page** — show "payment received" when the order is paid, else
   "awaiting" (poll or rely on the webhook having run by the time the buyer lands).

## Verification (Stripe test mode)

- `stripe listen` running; place an order with `stripe`:
  - card `4242 4242 4242 4242` → intent succeeds → webhook → order `paid`,
    payment `succeeded`, providerRef = intent id.
  - card `4000 0000 0000 0002` → declined → order stays `pending`/`awaiting`, no
    stock double-count.
  - card `4000 0025 0000 3155` (3DS) → completes after the auth challenge.
- Confirm idempotency: replay the webhook → no duplicate state change (guarded by
  `paymentStatus !== "paid"`).

## Risks

- **Raw body for signature** — the webhook must read the unparsed body; verified in
  code but re-check on the target host (some adapters pre-parse).
- **Webhook race** — the buyer may hit the confirmation page before the webhook
  lands; show "processing" and let the webhook finalize.
- **Amount/currency** — the PaymentIntent amount must equal the order total (cents)
  and currency; asserted in the live test.
- **Keys are secrets** — set them in the host env, never commit; test keys only
  until a real launch.
