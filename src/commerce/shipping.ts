import type { Payload } from "payload";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface ShippingResult {
  amountCents: number;
  label: string;
}

/**
 * Pick a shipping rate for an order. First active rate (by sortOrder) whose
 * countries include the order's country (or is unrestricted) and whose
 * minSubtotal is met; free when freeOverSubtotal is reached. No match → free
 * (fail open — documented; a "require a rate" flag can be added later).
 */
export async function resolveShipping(
  payload: Payload,
  { country, subtotalCents }: { country?: string; subtotalCents: number },
): Promise<ShippingResult> {
  const { docs } = await payload.find({
    collection: "shipping-rates",
    where: { active: { equals: true } },
    sort: "sortOrder",
    limit: 100,
    overrideAccess: true,
  });

  for (const r of docs as any[]) {
    const codes = (r.countries ?? [])
      .map((c: any) => String(c?.code ?? "").toUpperCase())
      .filter(Boolean);
    if (codes.length && country && !codes.includes(country.toUpperCase())) continue;
    if (Number(r.minSubtotal ?? 0) > subtotalCents) continue;
    if (r.freeOverSubtotal != null && subtotalCents >= Number(r.freeOverSubtotal)) {
      return { amountCents: 0, label: r.label };
    }
    return { amountCents: Number(r.amount ?? 0), label: r.label };
  }
  return { amountCents: 0, label: "" };
}
