// Money is integer cents everywhere. These helpers keep the arithmetic and
// formatting in one place.

export function lineTotal(unitPriceCents: number, quantity: number): number {
  return Math.max(0, Math.round(unitPriceCents)) * Math.max(0, Math.round(quantity));
}

export function sumCents(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function formatMoney(cents: number, currency = "cad"): string {
  try {
    return new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

export const DEFAULT_CURRENCY = process.env.COMMERCE_CURRENCY || "cad";
