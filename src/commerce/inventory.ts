import type { Payload, PayloadRequest } from "payload";
import { putBackStock, takeStock } from "./db";

// Stock moves when an order is PAID, not when it is placed: an unpaid order must
// not be able to hold stock, or anyone could empty the catalogue with orders they
// never pay for. Each move is a single conditional UPDATE (see ./db), so two
// orders paying for the last unit cannot both succeed.

export interface StockLine {
  variant: string | number;
  quantity: number;
}

export type CommitResult = { ok: true } | { ok: false; variant: string | number };

/**
 * Take stock for every tracked line, all or nothing. If any line is short, the
 * lines already taken are put back and the short variant is reported.
 */
export async function commitStock(payload: Payload, lines: StockLine[], req?: PayloadRequest): Promise<CommitResult> {
  const taken: StockLine[] = [];
  for (const line of lines) {
    const result = await takeStock(payload, line.variant, line.quantity, req);
    if (result === "short") {
      await releaseStock(payload, taken, req);
      return { ok: false, variant: line.variant };
    }
    if (result === "taken") taken.push(line);
  }
  return { ok: true };
}

/** Return stock for tracked lines (e.g. when a paid order is cancelled). */
export async function releaseStock(payload: Payload, lines: StockLine[], req?: PayloadRequest): Promise<void> {
  for (const line of lines) await putBackStock(payload, line.variant, line.quantity, req);
}
