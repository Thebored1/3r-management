import type { Payload } from "payload";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface TaxResult {
  taxCents: number;
  label: string;
}

/**
 * Compute tax for an order: first active rate (by sortOrder) matching country and
 * region, applied to the configured base. Rounded once at the order level to avoid
 * per-line drift. No match → 0 (fail open — documented).
 */
export async function resolveTax(
  payload: Payload,
  {
    country,
    region,
    subtotalCents,
    shippingCents,
  }: { country?: string; region?: string; subtotalCents: number; shippingCents: number },
): Promise<TaxResult> {
  const { docs } = await payload.find({
    collection: "tax-rates",
    where: { active: { equals: true } },
    sort: "sortOrder",
    limit: 100,
    overrideAccess: true,
  });

  for (const r of docs as any[]) {
    if (r.country && country && String(r.country).toUpperCase() !== country.toUpperCase()) continue;
    if (r.region && region && String(r.region).toLowerCase() !== region.toLowerCase()) continue;
    const base = r.base === "subtotal_plus_shipping" ? subtotalCents + shippingCents : subtotalCents;
    const taxCents = Math.round((base * Number(r.rateBps ?? 0)) / 10000);
    return { taxCents, label: r.label };
  }
  return { taxCents: 0, label: "" };
}
