// Writes the site's seed content (src/seed): the pages and Site Settings.
//
//   npx payload run scripts/seed-example.ts
//   SEED_ONLY=home npx payload run scripts/seed-example.ts   # just those slugs, no settings
//
// Uses Payload's local API, so it needs no running server and no password.
// Safe to re-run: pages are matched on slug and updated in place, which also
// means a re-run overwrites edits made in the admin to those pages.

import { getPayload } from "payload";
import config from "../src/payload.config";
import { seedContent } from "../src/seed";

const only = (process.env.SEED_ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const payload = await getPayload({ config });
const n = await seedContent(payload, console.log, only);
console.log(`done: ${n} page(s)`);
process.exit(0);
