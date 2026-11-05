#!/usr/bin/env node
// Proves supabase/setup.sql works before anyone creates a Supabase project:
// runs it on an in-memory Postgres (PGlite), checks what it built, then points
// Payload at that database and confirms every migration reads as applied.
//
//   node scripts/verify-supabase-setup.mjs
//   node scripts/verify-supabase-setup.mjs --first-start   # also: SEED_ON_EMPTY fills it on first start
//   node scripts/verify-supabase-setup.mjs --seed scripts/seed-example.ts   # also: a seed script writes through Payload
//   DATABASE_SCHEMA=cms node scripts/verify-supabase-setup.mjs              # a schema-isolated setup
//
// Supabase's storage.buckets table is stubbed, since PGlite is plain Postgres.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const schema = process.env.DATABASE_SCHEMA || "public";
const seedIdx = process.argv.indexOf("--seed");
const seed = seedIdx > -1 ? process.argv[seedIdx + 1] : "";
const sql = fs.readFileSync(path.join(root, "supabase/setup.sql"), "utf8");
const listed = [...fs.readFileSync(path.join(root, "src/migrations/index.ts"), "utf8").matchAll(/name:\s*'([^']+)'/g)].length;
const fail = (m) => { console.error(`FAIL  ${m}`); process.exit(1); };
const ok = (m) => console.log(`ok    ${m}`);

const db = new PGlite();
await db.exec(`CREATE SCHEMA storage; CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false);`);
try { await db.exec(sql); } catch (e) { fail(`setup.sql did not run: ${e.message}`); }
const one = async (q) => (await db.query(q)).rows[0];
const t = await one(`SELECT count(*)::int n, count(*) FILTER (WHERE rowsecurity)::int rls FROM pg_tables WHERE schemaname = '${schema}'`);
if (!t.n) fail(`no tables in schema "${schema}" (is DATABASE_SCHEMA right?)`);
if (t.rls !== t.n) fail(`row level security is off on ${t.n - t.rls} of ${t.n} tables`);
ok(`${t.n} tables in "${schema}", row level security on all of them`);
const m = await one(`SELECT count(*)::int n FROM "${schema}"."payload_migrations"`);
if (m.n !== listed) fail(`${m.n} migrations recorded, ${listed} in src/migrations/index.ts`);
ok(`${m.n} migrations recorded as applied`);
const b = await one(`SELECT count(*)::int n FROM storage.buckets WHERE public`);
if (!b.n) fail("no public media bucket");
ok("public media bucket created");

const port = 55400 + Math.floor(Math.random() * 500);
// Payload opens a small pool, so allow several connections (the default is one).
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
await server.start();
const env = { ...process.env, DATABASE_URI: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`, PAYLOAD_SECRET: process.env.PAYLOAD_SECRET || "verify-only-secret" };
// Async on purpose: the database answers from this same process, so a
// blocking spawn would leave Payload waiting on a server that cannot reply.
const run = (args) =>
  new Promise((resolve) => {
    const p = spawn("npx", ["payload", ...args], { cwd: root, env });
    let stdout = "", stderr = "";
    p.stdout.on("data", (d) => (stdout += d));
    p.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => p.kill(), 300_000);
    p.on("close", (status) => { clearTimeout(timer); resolve({ status, stdout, stderr }); });
  });

const status = await run(["migrate:status"]);
const out = (status.stdout + status.stderr).replace(/\x1b\[[0-9;]*m/g, "");
if (status.status !== 0 || /\bNo\s*│/.test(out) || !/Yes/.test(out)) { console.error(out); fail("Payload does not see every migration as applied"); }
ok("Payload reads every migration as applied (nothing for `payload migrate` to do)");

if (process.argv.includes("--first-start")) {
  // Boot Payload the way a fresh deploy does, with SEED_ON_EMPTY on, and count
  // what it wrote. The probe has to live in the project to import the config.
  const probe = path.join(root, ".verify-first-start.ts");
  fs.writeFileSync(probe, `import { getPayload } from "payload";\nimport config from "./src/payload.config";\nconst p = await getPayload({ config });\nconst { totalDocs } = await p.count({ collection: "pages", where: { _status: { equals: "published" } } });\nconsole.log("PAGES=" + totalDocs);\nprocess.exit(0);\n`);
  env.SEED_ON_EMPTY = "true";
  const r = await run(["run", probe]);
  fs.rmSync(probe, { force: true });
  delete env.SEED_ON_EMPTY;
  const n = Number(/PAGES=(\d+)/.exec(r.stdout)?.[1] ?? 0);
  if (r.status !== 0 || n === 0) { console.error(r.stdout + r.stderr); fail("first start with SEED_ON_EMPTY=true did not seed any published page"); }
  ok(`first start with SEED_ON_EMPTY=true seeded ${n} published page(s)`);
}

if (seed) {
  const r = await run(["run", seed]);
  if (r.status !== 0) { console.error(r.stdout + r.stderr); fail(`${seed} failed against the setup database`); }
  ok(`${seed} wrote through Payload`);
}
await server.stop();
console.log("\nsupabase/setup.sql is ready to paste into the Supabase SQL editor.");
process.exit(0);
