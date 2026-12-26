import type { Payload } from "payload";
import { SITE_GLOBALS, SITE_PAGES } from "./site";

// ============================================================
// Site content as code: the pages and Site Settings a fresh database starts
// with. Two ways in:
//
//   npx payload run scripts/seed-example.ts   upserts it now (any database)
//   (automatic, off with SEED_ON_EMPTY=false)  Payload seeds it on start-up when
//                                             the database has no pages yet
//                                             (onInit in payload.config.ts)
//
// The second is what makes a new deploy self-contained: create the database
// from supabase/setup.sql, deploy, and the first start fills it. It never
// touches a database that already has a page, so it cannot overwrite edits.
//
// A site built on nextblocks puts its own pages here (./site).
// ============================================================

export type SeedPage = {
  title: string;
  slug: string;
  /** A plain block tree (see GET /api/blocks). */
  layout: unknown;
  description?: string;
  /** Browser-tab title, when it is not "<title> — <site name>". */
  metaTitle?: string;
  noindex?: boolean;
};

export const SEED = { globals: SITE_GLOBALS as Record<string, unknown>, pages: SITE_PAGES };

/** Upserts every seed page (matched on slug) and the Site Settings. */
export async function seedContent(payload: Payload, log: (msg: string) => void = console.log, only: string[] = []) {
  if (!only.length) {
    await payload.updateGlobal({ slug: "site-settings", data: SEED.globals as never });
    log("updated site settings");
  }
  const pages = only.length ? SEED.pages.filter((p) => only.some((o) => p.slug === o || p.slug.startsWith(`${o}/`))) : SEED.pages;
  for (const p of pages) {
    const { docs } = await payload.find({ collection: "pages", where: { slug: { equals: p.slug } }, limit: 1, depth: 0 });
    // _status matters: drafts are enabled on Pages, so without it a seeded page
    // is a draft and a fresh install shows an empty site with no hint why.
    const data = {
      title: p.title,
      slug: p.slug,
      _status: "published",
      layout: p.layout,
      meta: { ...(p.metaTitle ? { title: p.metaTitle } : {}), description: p.description, ...(p.noindex ? { noindex: true } : {}) },
    } as never;
    if (docs[0]) await payload.update({ collection: "pages", id: docs[0].id, data });
    else await payload.create({ collection: "pages", data });
    log(`${docs[0] ? "updated" : "created"} /${p.slug === "home" ? "" : p.slug}`);
  }
  return pages.length;
}

/**
 * First-start seed, on unless SEED_ON_EMPTY=false: only when the database has no
 * pages at all. Two cold starts racing both see zero and both create; the
 * slug is unique, so the loser's create fails and is logged, not fatal.
 */
export async function seedIfEmpty(payload: Payload) {
  if (process.env.SEED_ON_EMPTY === "false" || process.env.NODE_ENV === "test") return;
  try {
    const { totalDocs } = await payload.count({ collection: "pages" });
    if (totalDocs > 0) return;
    const n = await seedContent(payload, (m) => payload.logger.info(`[seed] ${m}`));
    payload.logger.info(`[seed] empty database seeded with ${n} page(s)`);
  } catch (err) {
    payload.logger.error({ err }, "[seed] first-start seed failed (the site still runs; seed it with scripts/seed-example.ts)");
  }
}
