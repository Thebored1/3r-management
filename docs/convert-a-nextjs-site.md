# Converting an existing Next.js site to nextblocks

**For an agent.** You've been given an existing Next.js project and told: *build this project
into nextblocks*. This is the whole procedure. When you're done, the owner does only this:

1. Create a Supabase project.
2. Paste `supabase/setup.sql` into its SQL editor and press Run.
3. Import the repo into Vercel, paste the environment variables you listed, and deploy.
4. Open `/admin` and create the first admin user.

Everything else is your job: code, content, database schema, storage, security and docs.
Never leave a step that needs a terminal, a CLI login or a script run against production.

**The starter:** [github.com/Thebored1/nextblocks](https://github.com/Thebored1/nextblocks),
branch `main`. It's a **private** repo, so if `git clone` fails, ask the owner for access.
Read these before you start; this guide assumes them:

- `README.md`: how a block is defined, the agent API, SEO, security, the gotchas table.
- `CLAUDE.md`: the load-bearing rules (webpack, the four-place block registration, migrations).
- `docs/building-pages.md`: how to cut a design into blocks. Every page you build uses it.

---

## 0. What nextblocks is, in one paragraph

A Next.js 16 + Payload 3 app. Pages are **trees of blocks** stored as JSON in Payload's
`pages` collection. The public site renders them on the server (no editor JavaScript). Editors
change them on a canvas at `/admin`, clicking text on the real page and typing. Agents write them
over `/api/pages` (vocabulary at `GET /api/blocks`). Payload gives auth, drafts, versions and
media. SQLite locally; Postgres (Supabase) in production, with the schema created by a
committed migration, never by Payload at runtime.

## 1. The shape of the job

**Start from nextblocks and bring the site into it**, not the other way round. The finished
project is a copy of nextblocks plus the site's code, blocks, content and assets. Copying Payload,
the canvas and the migrations into the old project is possible (the README says how), but it
leaves you fighting two configs. Don't.

Sort everything in the old site into two piles before writing anything:

| Becomes **CMS content** (blocks, editable at `/admin`) | Stays **code** (routes in `src/app/(site)/…`) |
| --- | --- |
| Marketing pages: home, about, services, landing pages, FAQ, contact, legal | Anything with logic: booking, checkout, auth, dashboards, search, account pages |
| Text, images, links, lists of cards, prices, testimonials | API routes, webhooks, cron jobs, server actions |
| Header menu, footer links, social links (Site Settings) | Payments, email routing and anything else whose correctness matters more than editability |

When unsure, ask: *would the owner want to change this without a developer?* Yes → blocks.
No, or if a wrong edit could break money or data → code. A code page can still use the site's
header, footer and styles.

## 2. Inventory the old project (write it down)

Make a short `docs/conversion-notes.md` in the new repo and fill it as you go:

- **Every route** (`app/**/page.tsx`, `pages/**`), with *content* or *code* from §1.
- **Every environment variable** the old code reads (`grep -rhoE "process\.env\.[A-Z0-9_]+" src app pages lib | sort -u`),
  what it's for, and whether it's public (`NEXT_PUBLIC_`).
- **Data sources:** an existing Supabase project? Other databases? CMS? Hard-coded JSON?
- **Third parties:** analytics, maps, fonts, embeds, payment providers, email. Each one needs
  its hosts in the CSP (§6).
- **Middleware**, redirects, rewrites, headers in the old `next.config`.
- **Assets:** `public/`, fonts, favicons, OG images, PDFs.
- **Anything at `/admin` or `/api/<name>`.** Payload owns `/admin` and `/api/*` (§4).

## 3. Scaffold

```bash
git clone https://github.com/Thebored1/nextblocks.git <new-site>
cd <new-site>
git remote rename origin nextblocks        # keep the starter as an upstream, not the origin
npm install
cp .env.example .env                       # PAYLOAD_SECRET can be any string locally
npm run dev                                # http://localhost:3000, then /admin → create a user
```

Then:

- Set `name`, `description` and `repository` in `package.json` to the site's.
- Replace `src/app/icon.svg` with the site's favicon.
- **The shop.** nextblocks ships a commerce module (Products, Carts, Orders, Payments, …). If the
  site doesn't sell online, hide it from editors: map those collections through a
  `hidden: true` admin wrapper in `payload.config.ts` and drop `...commerceEndpoints`. Keep the
  collections, because removing them means a different migration. If the site *does* sell, read
  `docs/ecommerce*.md`.
- **Keep `--webpack`** on `dev` and `build`. Turbopack compiles cleanly and then can't add
  blocks in the admin, even in production. See `CLAUDE.md`.

## 4. Port the code

**Layouts.** `src/app/(site)` and `src/app/(payload)` are separate root layouts. The site's
global CSS, fonts (`next/font`) and providers go in `(site)/layout.tsx` only. If they reach
the admin, they break it.

**Code routes** go under `src/app/(site)/…` exactly as they were. Server actions, route
handlers and components come across unchanged. Put shared libraries in `src/lib/` or a folder
named for the feature (`src/booking/`, …).

**Clashes with Payload:**
- **`/admin`.** If the old site already has `/admin` (an operator dashboard, say), move
  Payload's editor: set `routes: { admin: "/cms" }` in `payload.config.ts`, move
  `src/app/(payload)/admin` to `src/app/(payload)/cms`, and point
  `admin.importMap.importMapFile` at `app/(payload)/cms/importMap.js`.
- **`/api/*`.** Payload's REST catch-all lives at `/api/[...slug]`. A specific route such as
  `/api/stripe/webhook` still wins, but never name a route after a collection
  (`/api/pages`, `/api/users`, `/api/media`, …).

**`next.config.ts`.** Keep `export default withPayload(nextConfig)`. Merge the old redirects,
rewrites and headers into the existing functions; don't replace them. Remote image hosts go in
`NEXT_IMAGE_HOSTS`, never `hostname: "**"`. Supabase's host is added automatically.

**Middleware.** nextblocks' middleware is `src/proxy.ts` (CSP nonce, headers). Merge the old
middleware's logic into it rather than adding a second one, and keep its `matcher` excluding
the admin and `/api`.

**Environment-specific code.** Anything that hard-codes `localhost`, a staging URL or a project
id becomes an environment variable.

## 5. Build the pages as blocks

Follow `docs/building-pages.md`. In short:

1. **Use the generic blocks first** (Section, Columns, Card, Heading, Text, Image, Button, FAQ,
   Form, Links). For a design they can't express, write a **site block**.
2. **Site blocks** live in `src/blocks/<site>/<area>/` as `schema.ts` (props, defaults,
   descriptions), `views.tsx` (pure views with no hooks; interactive bits are small client
   components) and `craft.tsx`. Register them in **all four places** (`manifest`, views, the
   craft `resolver` and `BLOCK_LIST`, and `VIEWS` in `RenderTree.tsx`).
   `tests/unit/registration.test.ts` fails if you miss one.
3. **Every string, image, link and list is a prop**, with the old site's content as the default.
   Images are `kind: "url", media: "image"`, so editors get the upload/library picker and never
   type a path. After adding files to `public/`, run `node scripts/list-site-media.mjs`
   (a test checks the media library list matches `public/`).
4. **Scope the CSS** under a class the block renders, so it can't leak into other blocks or the
   admin canvas.
5. **Match the old site.** Screenshot both at 1440, 1024 and 390 wide and compare. Fix
   differences in the block, not with page-specific hacks.

**Header and footer.** Drive them from Site Settings (menu items, CTA, footer links, socials) so
editors can change links. Brand marks, contact details and layout can stay in code.

## 6. Content, security headers, SEO

**Seed content is code** (`src/seed/`). Replace `EXAMPLE_PAGES` / `EXAMPLE_GLOBALS` with the
site's pages and Site Settings, as `SeedPage[]` (title, slug, block tree, description). Split
large sites into one file per area. `npx payload run scripts/seed-example.ts` writes it to
whatever database `DATABASE_URI` points at, and `SEED_ONLY=home,about` limits it to those
slugs. Two warnings:

- **A re-seed overwrites that page's admin edits.** Once the owner starts editing, change content
  in `/admin` or ask first. Every save is in the page's version history.
- **Turn on the first-start seed for this site:** in `src/seed/index.ts`, make `seedIfEmpty`
  run unless `SEED_ON_EMPTY === "false"` (it's opt-in in the starter). The first boot on the empty
  production database then fills every page. It never touches a database that has a page.

**CSP** (`src/proxy.ts`). Add every third-party host the site loads from: scripts, frames
(maps, video, payment fields), images, fonts and `connect-src` beacons. A missing host fails
silently in the browser console, so open every page with DevTools and fix every CSP violation.
Analytics already has env-driven support (`NEXT_PUBLIC_ANALYTICS_*`). JSON-LD must carry the
nonce.

**SEO.** Fill each seed page's `description`. Set Site Settings → Site (name, description, share
image, socials) and Business (address, phone, hours) if it's a local business. Then run
`npm run seo:audit` against a local production build and fix what it reports.

**Forms.** Use the Form block or `<FormClient>`. Submissions land in the Submissions collection
and email `FORM_NOTIFY_TO`. If the old site posts somewhere else (a CRM, its own action), keep
that as code.

## 7. The database: one paste

The owner runs exactly one SQL file. Produce it like this.

**a. Choose the schema.**
- Fresh Supabase project, nothing else in it: leave `DATABASE_SCHEMA` unset (tables in `public`).
- **The old site already uses a Supabase project** (its own tables in `public`): set
  `DATABASE_SCHEMA=cms` so Payload's tables (`pages`, `users`, `site_settings`, …) can't collide
  with them, and reuse that project. Its other code keeps its tables and keys.

**b. Regenerate the migration for this site's final config.** The starter's migrations match the
starter. Generate a single fresh one so the SQL matches what this site's Payload expects:

```bash
rm src/migrations/*.ts src/migrations/*.json src/migrations/*.sql
printf "export const migrations = [];\n" > src/migrations/index.ts
DATABASE_URI=postgres://u:p@localhost:5432/x DATABASE_SCHEMA=<cms or empty> PAYLOAD_SECRET=x \
  npx payload migrate:create initial
npm run check:migration            # "up to date"
```

`migrate:create` doesn't connect: any well-formed `postgres://` string selects the dialect.
Do this **after** the last change to collections, fields or globals. Blocks don't change the
schema, because layouts are JSON. If you change a collection later, regenerate.

**c. Write the setup file:**

```bash
DATABASE_SCHEMA=<same as above> SUPABASE_MEDIA_BUCKET=media node scripts/supabase-setup-sql.mjs
```

`supabase/setup.sql` now holds, in one transaction:
- the schema (when `DATABASE_SCHEMA` is set);
- every table;
- the `payload_migrations` rows, so Payload doesn't re-run them on deploy;
- **row level security on every Payload table**, because Supabase serves the `public` schema to
  anyone holding the public anon key and the users table holds password hashes. Payload connects
  as the tables' owner and is unaffected;
- the public `media` Storage bucket.

**d. Prove it before handing it over:**

```bash
DATABASE_SCHEMA=<same> node scripts/verify-supabase-setup.mjs --first-start --seed scripts/seed-example.ts
```

This runs the file on an in-memory Postgres and checks the tables, RLS, recorded migrations and
the bucket. It then boots Payload against it, confirms nothing is left to migrate, confirms a
first start with `SEED_ON_EMPTY=true` seeds published pages, and runs your seed. All lines must
say `ok`. Commit `supabase/setup.sql`.

## 8. Storage

Uploads made in the admin go to Supabase Storage once three variables are set
(`src/lib/supabase-storage.ts`); the bucket comes from the SQL file. Files the site ships with
stay in `public/`, served by Vercel. Keep them light: compress photos (≤ 2048px, JPEG q≈85),
and render them through `next/image` or `/_next/image` so visitors get resized copies. On
Vercel's Hobby plan, the bandwidth limit is real: a site of raw 4 MB photos gets paused.

## 9. Environment variables

Write the full list into `DEPLOY.md` (§11) and `.env.example`:

| Variable | Value | Where the owner gets it |
| --- | --- | --- |
| `PAYLOAD_SECRET` | a long random string | `openssl rand -hex 32`, or any password generator. Never reuse a dev value. |
| `DATABASE_URI` | `postgresql://postgres.<ref>:<password>@aws-…pooler.supabase.com:6543/postgres` | Supabase → **Connect** → **Transaction pooler** (port **6543**). Percent-encode special characters in the password (`@` → `%40`). Not the direct `db.<ref>` host: it's IPv6-only and fails from Vercel. |
| `DATABASE_SCHEMA` | `cms` | Only if you chose a separate schema in §7. Must match the SQL. |
| `NEXT_PUBLIC_SITE_URL` | `https://www.example.com` | The live origin. The build fails without it. Use the `vercel.app` URL until the domain is attached, then update and redeploy. |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | the `service_role` key | Supabase → Settings → API. Server-only; never `NEXT_PUBLIC_`. |
| `SUPABASE_MEDIA_BUCKET` | `media` | As in the SQL file |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `FORM_NOTIFY_TO` | | Their mail provider (Brevo, Resend, Postmark SMTP, …). Without these, password resets and form emails go only to the log. |
| `NEXT_PUBLIC_ANALYTICS_PROVIDER`, `NEXT_PUBLIC_ANALYTICS_ID` | `ga4` / `G-…` | Optional |
| the old site's own variables | | from §2 |

`SEED_ON_EMPTY` needs no value if you made first-start seeding default on (§6).

## 10. Vercel

- Add `vercel.json` with `"regions"` set to the Vercel region nearest the Supabase region
  (e.g. Supabase `ap-northeast-2` (Seoul) → `icn1`, `us-east-1` → `iad1`, `eu-central-1` → `fra1`).
  Every page talks to the database, so a cross-ocean hop is felt on every request.
- Framework preset Next.js; build command `npm run build` (it already passes `--webpack`).
- **Hobby (free) plan:** Vercel blocks deployments of commits whose git author isn't the account
  owner. If the owner's Vercel is Hobby and the repo has other committers, the owner deploys from
  their own GitHub account (import the repo there), or deploys with the Vercel CLI from a
  git-free export. Say this in `DEPLOY.md` if it applies.
- After the first deploy, **create the admin user immediately**: until one exists, anyone can.

## 11. Hand-over files

Add these to the new repo:

- **`DEPLOY.md`**, written for the owner, not a developer:
  1. Create a Supabase project (pick the region nearest their customers).
  2. SQL editor → New query → paste all of `supabase/setup.sql` → Run. (It runs once; a second
     run fails safely and changes nothing.)
  3. Copy the values in §9 from the Supabase dashboard.
  4. Vercel → Add New → Project → import the repo → paste the environment variables → Deploy.
  5. Open `https://<site>/admin` (or `/cms`) and create the first user.
  6. Add the domain in Vercel, set `NEXT_PUBLIC_SITE_URL` to it, Redeploy.
- **`CLAUDE.md`** for the next agent: what's content and what's code, where the site's blocks
  are, how to seed (and that a re-seed overwrites edits), how to regenerate the migration and
  setup SQL after a schema change, and the deploy route.
- **`docs/conversion-notes.md`** from §2, with anything you couldn't port and why.

## 12. Done means

Run all of these and fix anything red:

```bash
npx tsc --noEmit && npx eslint src tests scripts
npm test
npm run check:migration
NEXT_PUBLIC_SITE_URL=http://localhost:3000 npm run build && npm start   # then click through it
npm run seo:audit
DATABASE_SCHEMA=<same> node scripts/verify-supabase-setup.mjs --first-start --seed scripts/seed-example.ts
```

And by hand, in the production build (`npm run build && npm start`, not `dev`):

- Every page of the old site exists, and side-by-side screenshots at 1440 / 1024 / 390 match.
  No horizontal scroll on a phone.
- In the admin: open a page, click text and type, **drag a block to reorder it**, add a block
  (its fields render, not a grey skeleton), pick an image from the library and upload one, save,
  publish, and see it on the site.
- The browser console is free of CSP violations and 404s on every page.
- Code routes (booking, forms, checkout…) work end to end in the test modes of their providers.
- `grep -rn "localhost\|vercel.app\|<old project ref>" src` shows nothing that should be an env var.

## Pitfalls that cost real time

| Symptom | Cause | Fix |
| --- | --- | --- |
| New block is a grey skeleton in the admin | Turbopack | `--webpack` on `dev` and `build` |
| Blocks won't drag, only in production | React 19 + Craft.js memo | Keep the cached `handlers` factory in `LayoutCanvas.tsx`; test drag in `next start` |
| Build fails: `NEXT_PUBLIC_SITE_URL` | Unset, on purpose | Set it (localhost for a local build) |
| Every route 404s or times out in production | Wrong database URL: the direct host (IPv6), the session pooler, or an unencoded password | Transaction pooler on 6543, percent-encoded password |
| `relation "pages" does not exist` | `setup.sql` not run, or `DATABASE_SCHEMA` differs between the SQL and Vercel | Run it; make both the same |
| Deploy tries to re-create tables | `payload_migrations` rows missing | Use `setup.sql` from the script, which records them |
| Images from uploads blocked | Supabase host missing from the CSP or image hosts | Set `NEXT_PUBLIC_SUPABASE_URL`; both are derived from it |
| Admin edits vanish | A re-seed overwrote them | Don't re-seed edited pages; restore from the page's Versions |
| Form/email logo broken in emails | Email templates point at an absolute URL whose file isn't in `public/` | Keep every file an email references at that exact path |
| Admin form read-only, Save greyed out | `next build` ran while `next dev` was running | Stop both, `rm -rf .next`, restart |
| Array field silently 500s | A field named `id` inside an array | Rename it |
| `git` diffs show every line changed | A tool rewrote CRLF files as LF | Preserve line endings when editing |
| The site gets paused for bandwidth | Raw full-size images served directly | Compress, and route images through the optimiser |

## What comes back to nextblocks

If you build something generic (a block, a field, a helper, a script, a fix to the starter), note
it in `docs/conversion-notes.md` under "for upstream". **Mechanism travels, content doesn't:**
nothing naming the site, its address, phone or imagery goes back into the starter (see
`CLAUDE.md`).
