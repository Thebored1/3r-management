// Pluggable payment providers. `manual` is always available (order created
// awaiting out-of-band payment); `stripe` activates when STRIPE_SECRET_KEY is set.
// Checkout never hardcodes a provider — it looks one up here by name.
//
// The stripe adapter talks to the Stripe REST API with fetch (no SDK dependency),
// so the platform stays dependency-light. It is written from Stripe's documented
// API but must be tested against Stripe test mode once keys are set.

export interface PaymentContext {
  orderId: string | number;
  orderNumber: string;
  amountCents: number;
  currency: string;
  email: string;
}

export interface StartResult {
  ok: boolean;
  /** Provider intent/charge id, stored on the payment row. */
  providerRef?: string;
  /** "created" = awaiting client confirmation (e.g. Stripe); "succeeded" = captured now. */
  status: "created" | "succeeded" | "failed";
  /** Anything the client UI needs to complete payment (e.g. a Stripe client secret). */
  clientAction?: Record<string, unknown>;
  error?: string;
}

export interface PaymentProvider {
  name: string;
  isConfigured(): boolean;
  /** Begin payment for an order. */
  start(ctx: PaymentContext): Promise<StartResult>;
}

// ---------------------------------------------------------------------------
// manual — always available. No online capture; the merchant confirms payment
// out of band (deposit, invoice, e-transfer). The order is created "awaiting".
// ---------------------------------------------------------------------------
const manual: PaymentProvider = {
  name: "manual",
  isConfigured: () => true,
  async start() {
    return { ok: true, status: "created" };
  },
};

// ---------------------------------------------------------------------------
// stripe — creates a PaymentIntent and returns its client secret. UNTESTED
// without keys; gated by isConfigured().
// ---------------------------------------------------------------------------
const stripe: PaymentProvider = {
  name: "stripe",
  isConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY),
  async start(ctx) {
    try {
      const key = process.env.STRIPE_SECRET_KEY!;
      const body = new URLSearchParams({
        amount: String(ctx.amountCents),
        currency: ctx.currency,
        "automatic_payment_methods[enabled]": "true",
        receipt_email: ctx.email,
        "metadata[orderNumber]": ctx.orderNumber,
        "metadata[orderId]": String(ctx.orderId),
      });
      const res = await fetch("https://api.stripe.com/v1/payment_intents", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      });
      if (!res.ok) return { ok: false, status: "failed", error: `Stripe ${res.status}: ${await res.text()}` };
      const intent = (await res.json()) as { id?: string; client_secret?: string };
      return {
        ok: true,
        status: "created",
        providerRef: intent.id,
        clientAction: { provider: "stripe", clientSecret: intent.client_secret },
      };
    } catch (e) {
      return { ok: false, status: "failed", error: (e as Error).message };
    }
  },
};

const REGISTRY: Record<string, PaymentProvider> = { manual, stripe };

export function getPaymentProvider(name: string): PaymentProvider | undefined {
  return REGISTRY[name];
}

/** The provider to use when the caller doesn't specify one. */
export function defaultProviderName(): string {
  const preferred = process.env.COMMERCE_DEFAULT_PROVIDER;
  if (preferred && REGISTRY[preferred]?.isConfigured()) return preferred;
  if (stripe.isConfigured()) return "stripe";
  return "manual";
}
