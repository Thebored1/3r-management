// Creates an administrator in the live database (TPOOL in .env). Asks for the
// email and password here in the terminal; neither is stored or shown.
//   npm run create-admin
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";

const uri = process.env.TPOOL;
if (!uri?.startsWith("postgres")) { console.error("Set TPOOL in .env to the Supabase transaction pooler address."); process.exit(1); }
if (!process.stdin.isTTY) { console.error("Run this in a terminal, so the password can be typed privately."); process.exit(1); }

let hidden = false;
const rl = createInterface({ input: process.stdin, output: process.stdout });
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => { if (!hidden || /[\r\n]/.test(s)) write(hidden ? "\n" : s); };
const ask = (q, secret = false) => new Promise((done) => {
  hidden = false;
  rl.question(q, (a) => { hidden = false; done(secret ? a : a.trim()); });
  hidden = secret;
});
const email = await ask("Email: ");
const password = await ask("Password (12 characters or more, not shown): ", true);
const again = await ask("Password again: ", true);
rl.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error("That is not an email address."); process.exit(1); }
if (password.length < 12) { console.error("Use at least 12 characters."); process.exit(1); }
if (password !== again) { console.error("The passwords do not match."); process.exit(1); }

const r = spawnSync("npx", ["payload", "run", "scripts/create-admin-run.ts"], { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, DATABASE_URI: uri, SEED_ON_EMPTY: "false", NEW_ADMIN_EMAIL: email, NEW_ADMIN_PASSWORD: password } });
process.exit(r.status ?? 1);
