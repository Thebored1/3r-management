# nextblocks

A **Next.js + Payload starter with an on-canvas block editor.**

Editors click text on the real page and type. Agents drive the same documents over HTTP.
Auth, database, media, drafts, versions and document locking come from Payload.

```bash
npm install
cp .env.example .env          # set PAYLOAD_SECRET
npm run dev                   # http://localhost:3000
```

Then visit `/admin`, create the first user, and optionally seed an example page:

```bash
npx payload run scripts/seed-example.ts
```

The seed uses Payload's local API, so it needs no running server and no password.

| Route | What it is |
| --- | --- |
| `/` and `/[...slug]` | The published site — server-rendered, ships no editor JavaScript |
| `/admin` | Payload admin; the page **layout** field is the block canvas |
| `/api/blocks` | Self-describing block vocabulary for agents |
| `/api/*` | Payload REST (and `/api/graphql`) |

---

## When to use this, and when not to

Payload's own website template is better for a normal content site — it ships Pages, blocks,
live preview and SEO out of the box:

```bash
npx create-payload-app@3.87.1     # choose the website template
```

**Use this starter instead when you want on-canvas editing** — dragging blocks and typing
directly on the rendered page. That is the one thing the official template does not do, and
it is the whole point of this repo.

You can also lift just `src/blocks`, `src/editor`, `src/render` and `src/lib/doc.ts` into a
template-based project and mount the canvas as one field. That is how it was integrated into
an existing site.

---

## How it works

Every block is defined once and rendered twice:

| Layer | File | Runs where |
| --- | --- | --- |
| **View** — how it looks | `src/blocks/views.tsx` | Server *and* client |
| **Craft wrapper** — how it's edited | `src/blocks/kit/*.tsx` | Editor only |
| **Manifest** — props, defaults, limits | `src/blocks/manifest.ts` | Editor *and* agents |

The published page walks the saved tree and renders the same view components on the server
(`src/render/RenderTree.tsx`), so the canvas and the live page cannot drift apart, and the
public page ships **no editor JavaScript**.

The canvas itself is a custom Payload field component (`src/editor/LayoutCanvas.tsx`). It
writes into Payload's form state via `useField`, so Save, drafts, versions and document
locking all apply — it owns no persistence of its own.

**Autosave is deliberately off** on Pages: the canvas writes on every keystroke, and autosave
would turn each character into a network write and a version entry. Writes are debounced.

## Blocks

`Section` · `Card` · `Row` · `Icon` · `Heading` · `Text` · `Image` · `Columns` · `Spacer` · `Divider` · `FAQ` · `Form` · `Links`

Enough to compose real layouts rather than fill in presets:

- **Section** — full-screen height, vertical placement, background image, gradient scrim
- **Card** — background, border, radius, padding (incl. x/y), shadow, hover, equal height
- **Row** — flex line; children keep their natural width (Columns is a grid and forces tracks)
- **Heading / Text** — size, weight, letter spacing, line height, casing, max line length
- **Button** — solid / outline / glass, arrow icons, letter spacing, casing
- **Columns** — 1–6 columns, fractional widths (`[5,7]`), nestable
- **FAQ** — questions and answers that also emit FAQPage structured data, lifted from the
  same props the page renders, so the two cannot disagree
- **Links** — a titled list of crawlable `<a>` links for body-content interlinking (related
  pages, resources). Each href runs through the same scheme allowlist as rich-text links

Styling uses concrete numbers and colours as inline styles, so every control is a real slider
or colour picker and nothing depends on a CSS scanner seeing a class name.

### Adding a block

1. Add a spec to `src/blocks/manifest.ts` (props, defaults, descriptions — agents read these).
2. Add a pure view to `src/blocks/views.tsx` (no hooks — it must render on the server).
3. Add the Craft wrapper + settings panel to the matching file in `src/blocks/kit/`
   (`containers`, `content` or `elements`), then register it in `resolver` and `BLOCK_LIST` in
   `src/blocks/craft.tsx` and re-export it there.
4. Map it in `VIEWS` in `src/render/RenderTree.tsx`.

Then **rebuild and restart** — a running server will not know about a new block until you do.

Shaping a design into blocks (sections, props, images, islands): [`docs/building-pages.md`](docs/building-pages.md).

## Agents

`GET /api/blocks` returns the whole vocabulary: every block, prop, default and constraint, the
document shape, the endpoints, and the concurrency rule. An agent needs no other documentation.

```bash
curl -X POST localhost:3000/api/pages \
  -H 'content-type: application/json' -H 'Authorization: JWT <token>' \
  -d '{ "title":"About", "slug":"about", "layout": {
        "type":"Section", "children":[
          { "type":"Heading", "props":{ "text":"About us", "level":1 } },
          { "type":"Columns", "props":{ "count":2, "widths":[2,1] }, "slots":{
              "col-0":[{ "type":"Text", "props":{ "html":"<p>Our story.</p>" } }],
              "col-1":[{ "type":"ImageBlock", "props":{ "src":"…" } }] } } ] } }'
```

`layout` accepts either that plain tree or already-compiled editor nodes. A tree is compiled
server-side (`src/lib/doc.ts`) by a `beforeValidate` hook, so node ids, parent links and column
wrappers are generated for you.

**Guard rails.** Unknown block types are rejected *with the list of valid ones*, so an agent can
self-correct. Out-of-range numbers are clamped, bad enums fall back to defaults, unknown props
are dropped. Rich-text HTML is sanitised — scripts, inline event handlers and `javascript:`
URLs stripped — because an agent's output should be treated as untrusted.

Every claim in that paragraph is covered by a test — see below.

## Forms

Drop a **Form** block onto a page, or write `<FormClient>` into a hand-built page — both post to
one endpoint, and every submission lands in the **Submissions** collection in the admin.

```
POST /api/forms/submit
{ "form": "Contact", "fields": { "name": "Ada", "email": "ada@example.com", "message": "Hi" } }
```

The endpoint (`src/endpoints/submitForm.ts`) is the only way a submission is written — the
collection denies `create` to everyone and the endpoint writes with `overrideAccess`, so a POST
straight to `/api/submissions` cannot skip the checks. Those are:

- **A honeypot.** A hidden field (`company_website`) that a person never fills and a bot does. A
  filled one gets a `200 OK` and is dropped — a rejection would just teach the bot which field to
  leave alone.
- **A rate limit.** Best-effort, per-IP, in memory — enough to slow a script, not a distributed
  flood. Same trade as the old admin guard; a CDN edge is the real answer.
- **Validation and sanitising** (`src/lib/forms.ts`, unit-tested): structural limits so a payload
  cannot be a denial-of-service, control characters stripped, and light checks on the two fields
  that are always wrong the same way — an email that is not one, a phone with no digits. Per-field
  *required* stays a client-side affordance, because anything can POST to the endpoint directly.

When email is configured, each submission emails `FORM_NOTIFY_TO`. If it fails the submission is
still saved — the visitor never loses their message to a mail outage.

## Site essentials

The pieces a real marketing site needs beyond rendering pages, all generic and driven by
environment or Site Settings so nothing site-specific is baked into the starter.

| Feature | Where | Notes |
| --- | --- | --- |
| **Email** | `SMTP_*`, `EMAIL_FROM` | Password resets and form notifications. Without `SMTP_HOST`, mail is written to the log instead of sent — fine locally, warned about in production. |
| **Analytics** | `NEXT_PUBLIC_ANALYTICS_PROVIDER` / `_ID` | `ga4`, `plausible` or `gtm`. Env-driven, not CMS: the provider's hosts are added to the CSP in middleware, and a beacon host missing from `connect-src` is silently dropped — so it has to be decided before the page renders. The snippet carries the page nonce. |
| **Staging noindex** | `NEXT_PUBLIC_ALLOW_INDEXING` | A non-production deploy — a preview, a localhost production build, an unset origin — serves `robots.txt` `disallow: /` and a `noindex` tag, so a staging copy never competes with the live site. Override either way with the flag. |
| **Navigation** | Site Settings → Header | Menu items already CMS-driven; a menu item may now carry one level of **dropdown** children, and the link matching the current path is highlighted. |
| **Structured data** | Site Settings → Site | An **identifiers** repeater (USDOT, VAT, DUNS…) emitted as `PropertyValue` on the Organization, and a **custom JSON-LD** escape hatch — site-wide and per-page — merged into the graph. Kept generic because which of these a business has is entirely industry-specific. |

## SEO

Every page carries the tags a crawler and a share card need, driven entirely from the CMS.

| Where | What an editor controls |
| --- | --- |
| Page → **SEO** tab | Meta title, description, share image, canonical, noindex, share-card type, and what the page *is* (page / service / article) |
| **Site Settings** → Site | Site name, default description, default share image, language, X/Twitter handle, social profile URLs |
| **Site Settings** → Business | Address, coordinates, phone, hours, price range, areas served |

Character counts and a search-result preview come from `@payloadcms/plugin-seo`; the last four
fields on the SEO tab — noindex, canonical, page type and share-card type — are added by this
repo (`src/fields/seo.ts`).

### What is generated

- **`/sitemap.xml`** — built per request from the database, so publishing a page does not need a
  deploy. Drafts and `noindex` pages are excluded; `lastModified` is the real edit time.
- **`/robots.txt`** — allows everything, disallows `/admin` and `/api`, points at the sitemap.
- **Metadata** — title, description, absolute canonical, Open Graph, Twitter card, robots, and
  `og:image` dimensions and alt taken from the upload itself.
- **A 404** inside the site layout, carrying `noindex, follow` so a soft 404 never gets listed.
- **A favicon** at `src/app/icon.svg` — a placeholder mark. Replace it; it is the asset everyone
  forgets, and the one a search result shows next to your name.
- **JSON-LD** — one `@graph` per page: `WebSite`, `Organization` and `WebPage` always,
  `BreadcrumbList` below the home page, `FAQPage` where there are FAQ blocks, and `Service` or
  `Article` when the page says it is one. `WebPage` is the node the rest hang off — the FAQ and
  the Article point back at it by id, so nothing describes a document the graph never named.

**No `meta keywords` field, deliberately.** Google has ignored the tag since 2009 and Bing reads
it as a spam signal, so the only thing it can still do is describe your page to a competitor.

Set **`NEXT_PUBLIC_SITE_URL`** to the public origin. Canonicals and `og:image` must be absolute —
a crawler resolving them has no page context, so a relative URL is dropped without complaint.
Without it everything falls back to `http://localhost:3000`, which means no preview card at all.

The value is inlined at build time, so **`npm run build` fails if it is unset** rather than
shipping localhost canonicals to the web — there is no later moment to catch it, and nothing at
runtime can tell the difference. Set it to `http://localhost:3000` deliberately for a local
production build; `.env.example` already does.

### Checking it

```bash
npm run seo:audit                        # against a local production build
npm run seo:audit https://example.com
```

Fetches every URL in `sitemap.xml` and inspects the HTML a crawler actually receives: one `<h1>`
per page, images with alt text, title and description within the lengths that get displayed, an
absolute canonical whose origin is the one the site is actually served from, a complete share
card, and structured data that parses. It also fails if a question in the FAQ schema is not
present in the page text, which is the one way that schema can quietly become a lie, and if a
page is listed in the sitemap while carrying `noindex` — a contradiction Search Console reports
as an error. Across the whole set it flags titles and descriptions repeated on more than one
page, which no single page can reveal. Exits non-zero, so it can gate a deploy.

It reads rendered output rather than source on purpose: the failure worth catching is the one
where the code looks right and the HTML is not.

That cuts both ways, and this script was an example of it. The FAQ comparison stripped tags but
not script *contents*, so the JSON-LD block counted as page text and every question matched
itself — a check that could not fail, on any page. Underneath it, entities were compared
undecoded, so once it did run it failed on any question containing an apostrophe. Both are fixed
and pinned by tests; the point is that a green check is not evidence until you have watched it
go red.

### Rules worth knowing

These are the decisions that are easy to get wrong and impossible to notice:

- **FAQ schema is generated from the FAQ blocks on the page.** One copy of each answer, so
  editing it changes what Google is given. A separate SEO field would drift the first time
  somebody edited one and not the other — and schema that disagrees with the visible page is
  what gets rich results withdrawn.
- **Breadcrumbs are rendered twice from one source.** A visible `<Breadcrumbs>` (crawlable ancestor
  `<a>` links, mounted atop each non-home page) and the `BreadcrumbList` JSON-LD are both built from
  the same `breadcrumbTrail()`, so the markup and the schema cannot drift. Ancestors are linked only
  when a page exists at that path: `services/x` yields *Home → X* when there is no `/services` page,
  rather than a crumb pointing at a 404. Move or remove the visible trail with one line in
  `src/app/(site)/[[...slug]]/page.tsx`.
- **LocalBusiness is off until you switch it on.** A half-filled address is treated as a quality
  problem, and the details are cross-checked against a Google Business Profile.
- **`noindex` renders `noindex, follow`** — the page leaves the index, its links keep passing
  value.
- **Empty fields are omitted, never emitted blank.** Geo needs both coordinates or it is dropped;
  one alone points somewhere else entirely.
- **JSON-LD carries the CSP nonce.** `script-src` applies to every `<script>` element whatever
  its type, so an unsigned block is dropped before a crawler reads it.

## Tests

```bash
npm test                  # everything
npm run test:unit         # pure functions, no database — a couple of seconds
npm run test:integration  # boots Payload against a scratch SQLite file
```

The integration suite creates a throwaway database in the OS temp directory and deletes it
afterwards, so it never touches `payload.db`.

| Area | Why it is tested |
| --- | --- |
| `sanitizeHtml` | 18 attack payloads. Rich text reaches `dangerouslySetInnerHTML` and an agent writes it — a regression here is stored XSS |
| `compile` | The guard rails above: unknown types rejected with the valid list, numbers clamped, enums defaulted, unknown props dropped |
| `decompile` | Nodes round-trip back to the authored shape |
| The `beforeValidate` hook | Whether a payload gets compiled, passed through, or scrubbed — the decision `compile()` alone cannot cover |
| Drafts | Unpublished pages stay invisible to anonymous readers |
| `buildMetadata` | The fallback chains - page, then site, then nothing - and absolute URLs. Nothing throws when a canonical is relative; it is simply ignored |
| Structured data | What gets *left out*: a business node that is not enabled, geo with one coordinate, a breadcrumb to a page that does not exist, FAQ entries with no answer |

Both write paths are tested for XSS: an authored tree *and* already-compiled nodes. Covering
only the first would leave the canvas save route open.

The suite was checked by breaking the source on purpose — removing the inline-handler scrub,
removing the minimum clamp, opening the drafts access rule, emitting `og:image` relative,
ignoring `noindex`, discarding a page's canonical, and publishing a disabled business node.
Every one was caught. A test that cannot fail is not covering anything.

One is deliberately *not* covered, and the test says so rather than looking green: an unknown
`schemaType` read back from the database. The collection rejects that write, so nothing going
through the API can reach the guard. It stays for values written straight to the database.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Webpack, not Turbopack — see the gotchas below |
| `npm test` | Unit and integration suites |
| `npm run seo:audit [url]` | Fetches every sitemap URL and checks what a crawler receives |
| `npx payload run scripts/seed-example.ts` | Writes the seed content in `src/seed` (the example home page); `SEED_ON_EMPTY=true` does the same on first start when the database has no pages |
| `node scripts/verify-supabase-setup.mjs --first-start` | Runs `supabase/setup.sql` on an in-memory Postgres, checks tables, RLS, migrations and bucket, then boots Payload on it |
| `npx payload run scripts/seed-faq-check.ts` | Creates an FAQ page — a worked example of the block, and an end-to-end check that FAQPage schema reaches the HTML |
| `node scripts/bench.mjs [url] [email] [password]` | Rough request timings against a running server |
| `python scripts/extract-migration-sql.py` | Turns the committed migration into paste-ready SQL |
| `node scripts/supabase-setup-sql.mjs` | One paste-ready Supabase setup file: all migrations, RLS, media bucket (`supabase/setup.sql`) |

## Gotchas for this stack

| Symptom | Cause | Fix |
| --- | --- | --- |
| Admin won't compile, parse error inside a `LICENSE` | `next.config.ts` not wrapped | keep `export default withPayload(nextConfig)` |
| `ERR_REQUIRE_ASYNC_MODULE` from the Payload CLI | project is CommonJS | keep `"type": "module"` |
| Admin renders unstyled, ~21px inputs | Payload's SCSS doesn't compile under Turbopack | keep `import "@payloadcms/next/css"` in `(payload)/layout.tsx` |
| API 500s, `no such column: …` | schema not pushed | run `npm run dev` once; in production run `payload migrate` |
| Site stylesheet leaking into the admin | one shared root layout | keep `(site)` and `(payload)` as separate root layouts |
| A new block is "unknown" to the API | server running an old build | rebuild and restart |
| Array field silently 500s | a field named `id` | `id` is reserved inside Payload arrays — rename it |
| Newly added block stays a grey skeleton; `Failed to find Server Action` in the log | Turbopack does not register the server action declared in `(payload)/layout.tsx` | keep `--webpack` on `dev` **and** `build` |
| Whole document form read-only, Save greyed out | `next build` was run while `next dev` was running — both write `.next/` | stop the server, `rm -rf .next`, restart |
| Canvas renders and selects, but blocks won't drag/drop or reorder — **only in a production build** | Craft.js keeps each drag's `Positioner`/`dragTarget` on a `DefaultEventHandlers` instance it makes inside a `useMemo`; React 19's production runtime discards and recreates that memo mid-drag, so `dragend` runs on a fresh handler whose `positioner` is null and the drop silently no-ops. `next dev` never triggers it | pass `<Editor>` a **cached** `handlers` factory so one handler survives the whole drag (`src/editor/LayoutCanvas.tsx`) |

### Why this starter does not use Turbopack

Next 16 defaults to Turbopack for `dev` and `build`. Under Turbopack the server
action Payload declares in `(payload)/layout.tsx` is never registered, so the
`POST` the admin makes to fetch a newly added block's fields returns 404 and the
block renders as an empty skeleton for ever. It affects every block, and the
production build too — a Turbopack build ships an admin nobody can add a block
in. For a starter whose whole point is a block canvas, that is fatal.

`dev:turbo` and `build:turbo` are kept so this can be retested on a future Next
release. Retest by **adding a block and checking its fields render** — Turbopack
compiles cleanly and only fails at runtime.

## Deploying

SQLite and local uploads by default; neither survives serverless. Set `DATABASE_URI` to a
`postgres://` URL and set a real `PAYLOAD_SECRET` — the build fails without one in production.
The adapter is chosen from the connection string, so the same code runs on both.

Uploads go to **Supabase Storage** once `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
and `SUPABASE_MEDIA_BUCKET` are set (`src/lib/supabase-storage.ts`); the bucket's host is added
to the image optimiser and the CSP automatically. Without them, uploads stay in `public/uploads`.

**Supabase in one paste:** `node scripts/supabase-setup-sql.mjs` writes `supabase/setup.sql`:
every migration, the `payload_migrations` rows, row level security on every Payload table
(Supabase serves the `public` schema through its Data API with the public anon key, so without
RLS the users table would be readable by anyone; Payload connects as the tables' owner and is
unaffected), and the public media bucket. Paste it into the Supabase SQL editor and run it
once on a new project. `DATABASE_SCHEMA=cms` puts the tables in their own schema; generate the
migration with the same value. Converting an existing Next.js site:
[`docs/convert-a-nextjs-site.md`](docs/convert-a-nextjs-site.md).

### Creating the tables

Postgres runs with `push: false`, so Payload will not create its own schema there. Apply the
committed migration once against the empty database:

```bash
DATABASE_URI=<your postgres url> npx payload migrate
```

Or paste `src/migrations/20260813_200407_initial.sql` into the SQL editor of a hosted Postgres
(Supabase, Neon) and run it once — same statements, no CLI required. It is wrapped in a
transaction and records itself in `payload_migrations`; without that row Payload treats the
migration as outstanding and the next deploy tries to apply it again.

**This migration matches the config as shipped.** Add a collection, a field or a block — which
is the point of a starter — and it is out of date. Regenerate rather than hand-edit:

```bash
DATABASE_URI=<a postgres:// url> npx payload migrate:create
python scripts/extract-migration-sql.py    # retarget the filename at the top first
```

Generating does not connect to the database; any well-formed `postgres://` string is enough to
select the dialect. Applying obviously does.

**Every site needs its own database.** The table names come from the config, so two sites
sharing one database would collide on `pages` immediately. A separate project per site is the
straightforward answer; `postgresAdapter` also takes a `schemaName`, but Payload marks it
experimental and it only works when no table or enum of the same name exists in another schema.

Create the first admin user immediately after the first deploy: until one exists, the endpoint
that creates one is open. Once a user exists Payload closes it — `POST /api/users` returns 403 —
so the exposure is only the window between going live and creating that account.

If you use remote images, set `NEXT_IMAGE_HOSTS` to a comma-separated allowlist. It is empty by
default so the image optimiser cannot be used to fetch arbitrary URLs. Uploads are served from
this origin and need no entry.

## Security

What the starter does for you:

| | |
| --- | --- |
| Rich text | Sanitised on write **and** on render, on both the authored-tree and compiled-node paths. URLs are checked against an allowlist of schemes (`http`, `https`, `mailto`, `tel`) after entities are decoded and control characters removed — a blocklist for `javascript:` was defeated by `&#106;avascript:`, by an embedded tab, and by `data:` |
| Layout writes | Compiled node graphs are validated, not trusted: unknown block types refused, numbers clamped, dangling references and cycles rejected. A cycle would otherwise recurse until the stack gave out, on every request for that page |
| Roles | Two — administrators can add and remove users, editors can do everything else. The role field is not editable by the user who holds it, and the first account is promoted automatically because it is created before any admin exists |
| Drafts | Private — anonymous reads are restricted to `_status: published`, and queries filter explicitly because the local API bypasses access rules |
| GraphQL playground | Development only; `/api/graphql` itself is unaffected |
| Headers | nosniff, Referrer-Policy, Permissions-Policy, HSTS, `frame-ancestors 'self'` |
| CSP | Nonce-based `script-src` with `strict-dynamic` on the public site, minted per request in `src/proxy.ts` |
| Images | Remote hosts allowlisted, not wildcarded |
| Secret | `PAYLOAD_SECRET` throws in production rather than falling back to a dev value |
| Uploads | `image/*` only; writes require authentication |

Where the edges are:

- **`style-src` still allows `'unsafe-inline'`.** A nonce can authorise a `<style>` element but
  not a `style="…"` attribute, and the block views set inline style attributes throughout — that
  is how the canvas expresses colour, spacing and layout. A page here carries hundreds of them.
  Script execution is what stored XSS needs, and `script-src` is strict.
- **`/admin` is not covered by the CSP.** It is Payload's own application, behind a login, and a
  strict policy there risks breaking the editor without addressing stored XSS, which is a
  public-site concern.
- **The CSP requires dynamic rendering.** A nonce is minted per request, so a page carrying one
  cannot be statically generated. That costs nothing here because the site is a single
  `force-dynamic` route — but if you add statically rendered pages, they will need excluding from
  the matcher in `src/proxy.ts`.
- **`npm audit` reports transitive advisories** (currently 1 low, 6 moderate) via
  `@payloadcms/db-sqlite → drizzle-kit → @esbuild-kit/esm-loader`. Build-time tooling, not
  runtime, and not resolvable without an upstream Payload bump — `npm audit fix` cannot clear
  them and forcing a version risks the database adapter.
