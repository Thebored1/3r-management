import type { Payload, PayloadRequest } from "payload";
import { and, eq, gte, isNotNull, sql } from "@payloadcms/db-sqlite/drizzle";

// Conditional single-statement writes for the few commerce operations that must
// not race: claiming a cart for checkout and moving stock. Payload's own
// update() reads then writes, so two requests can both pass the read. These go
// straight to the adapter's drizzle instance as one UPDATE … WHERE … RETURNING,
// which the database applies atomically. The drizzle helpers are dialect-neutral,
// so this runs unchanged on SQLite and Postgres.

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The adapter's drizzle handle — or, when called with a request that has an open
 * Payload transaction (e.g. from inside a hook), that transaction's handle, so
 * these writes commit or roll back with it (and SQLite does not block on its
 * own write lock). Mirrors Payload's internal getTransaction().
 */
async function adapter(payload: Payload, req?: PayloadRequest): Promise<{ db: any; tables: Record<string, any> }> {
  const a = payload.db as unknown as { drizzle?: any; tables?: Record<string, any>; sessions?: Record<string, { db?: any }> };
  if (!a.drizzle || !a.tables) throw new Error("commerce/db needs a drizzle-based database adapter");
  const txId = req?.transactionID ? await req.transactionID : undefined;
  const db = (txId != null && a.sessions?.[String(txId)]?.db) || a.drizzle;
  return { db, tables: a.tables };
}

/** Numeric ids arrive as strings from cookies and JSON; match the column type. */
const idValue = (id: string | number) => (typeof id === "string" && /^\d+$/.test(id) ? Number(id) : id);

/**
 * Move a cart from one status to another only if it is still in `from`.
 * True when this call made the change; false when another request got there first.
 */
export async function transitionCart(
  payload: Payload,
  cartId: string | number,
  from: string,
  to: string,
  req?: PayloadRequest,
): Promise<boolean> {
  const { db, tables } = await adapter(payload, req);
  const t = tables.carts;
  const rows = await db
    .update(t)
    .set({ status: to })
    .where(and(eq(t.id, idValue(cartId)), eq(t.status, from)))
    .returning({ id: t.id });
  return rows.length > 0;
}

export type TakeResult = "taken" | "untracked" | "short";

/**
 * Take `quantity` units of a variant if that many are in stock, in one statement.
 * Untracked variants (inventory NULL) are always available and never change.
 */
export async function takeStock(
  payload: Payload,
  variantId: string | number,
  quantity: number,
  req?: PayloadRequest,
): Promise<TakeResult> {
  const { db, tables } = await adapter(payload, req);
  const t = tables.product_variants;
  const id = idValue(variantId);
  const rows = await db
    .update(t)
    .set({ inventory: sql`${t.inventory} - ${quantity}` })
    .where(and(eq(t.id, id), isNotNull(t.inventory), gte(t.inventory, quantity)))
    .returning({ id: t.id });
  if (rows.length > 0) return "taken";
  const found = await db.select({ inventory: t.inventory }).from(t).where(eq(t.id, id)).limit(1);
  return found.length > 0 && found[0].inventory == null ? "untracked" : "short";
}

/** Return units to a tracked variant (no-op for untracked or missing variants). */
export async function putBackStock(
  payload: Payload,
  variantId: string | number,
  quantity: number,
  req?: PayloadRequest,
): Promise<void> {
  const { db, tables } = await adapter(payload, req);
  const t = tables.product_variants;
  await db
    .update(t)
    .set({ inventory: sql`${t.inventory} + ${quantity}` })
    .where(and(eq(t.id, idValue(variantId)), isNotNull(t.inventory)));
}

/* eslint-enable @typescript-eslint/no-explicit-any */
