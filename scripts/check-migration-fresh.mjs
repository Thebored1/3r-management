// Fails if the committed Postgres migration no longer matches the Payload
// config — the trap CLAUDE.md and the README both warn about, where adding a
// field (the whole point of a starter) silently leaves the migration behind.
//
//   node scripts/check-migration-fresh.mjs
//
// It asks Payload to generate a migration and reads the answer. Generation
// diffs the config against the committed schema snapshot (the .json beside the
// migration) — no database connection, so it runs anywhere. "No schema changes
// detected" means the two agree. Anything else means the config has moved on
// and the migration needs regenerating.
//
// The generate step can write files; this restores the migrations directory
// afterwards so the check never leaves the tree dirty.

import { execSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "src/migrations";
const INDEX = join(DIR, "index.ts");

const before = new Set(readdirSync(DIR));
const indexBefore = readFileSync(INDEX, "utf8");

let output = "";
try {
  output = execSync("npx payload migrate:create", {
    // stdin ignored so the "create a blank migration?" prompt takes its default
    // (no) on EOF rather than hanging.
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    env: {
      ...process.env,
      // Selects the Postgres dialect; generation never opens the connection.
      DATABASE_URI: process.env.DATABASE_URI ?? "postgres://check:check@localhost:5432/check",
    },
  });
} catch (error) {
  output = `${error.stdout ?? ""}${error.stderr ?? ""}`;
}

// Undo anything the generate step wrote, in every case.
for (const file of readdirSync(DIR)) {
  if (!before.has(file)) rmSync(join(DIR, file));
}
writeFileSync(INDEX, indexBefore);

if (/No schema changes detected/i.test(output)) {
  console.log("Migration is up to date with the Payload config.");
  process.exit(0);
}

console.error(
  "The committed migration is stale: the Payload config has changed since it was generated.\n\n" +
    "Regenerate it rather than hand-editing:\n" +
    "  DATABASE_URI=<a postgres:// url> npx payload migrate:create\n" +
    "  python scripts/extract-migration-sql.py   # retarget the filename at the top first\n\n" +
    "What Payload reported:\n" +
    output.trim(),
);
process.exit(1);
