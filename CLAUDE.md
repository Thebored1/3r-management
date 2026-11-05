@AGENTS.md

# nextblocks — project rules

`README.md` is the reference: how a block is defined, the agent contract, SEO, tests, and the
gotchas table. Read it before adding anything.

## Converting an existing Next.js site

**Read `docs/convert-a-nextjs-site.md`** when asked to build an existing project into
nextblocks. It ends with the owner doing only: create a Supabase project, paste
`supabase/setup.sql`, deploy on Vercel.

## Building pages

**Read `docs/building-pages.md` before building a page or a design block.** Editors edit blocks
in the admin, but a new kind of section is code. The guide covers reusing blocks, cutting a
design into self-contained sections, making every string, image, link and list a prop (images:
`media: "image"`), pure views with client islands, styling, and verification — and how to
hand-code a mockup so it ports to blocks mechanically.

## This is a starter, not a site

It is MIT-licensed and meant to be copied. Sites get built *from* it; it is not built from them.
When a site built on this needs something, it is normal to bring the mechanism back here — that
is how the SEO work, the structured-data graph and the audit script arrived. What must not come
back with it is that site's content.

**Mechanism travels. Content does not.**

| Comes back | Stays in the site |
| --- | --- |
| A block, a field, a helper, a script | Copy, imagery, brand colours |
| A test that pins behaviour | Test *fixtures* naming a real business |
| A gotcha worth documenting | Addresses, phone numbers, coordinates, social links |

This is not hypothetical. A real studio's address and telephone number reached the test fixtures
here by exactly that route — copied along with the tests they belonged to — and sat in a public
repository until someone noticed. Ported tests need their fixtures rewritten, not pasted.

Use values nobody could mistake for real: `example.com` is reserved for documentation by
RFC 2606, and `+1 555` numbers are the reserved fictional range.

The tell that this has gone wrong is tone. If the defaults, the help text and the examples all
come from one industry, the starter reads as a starter for that industry. Check it the cheap way
before committing a port:

```bash
grep -rniE "<the site's name>|<its city>|<its phone>" src/ scripts/ tests/ *.md
```

## Load-bearing, and silent when broken

- **`--webpack` stays on `dev` and `build`.** Under Turbopack the server action Payload declares
  in `(payload)/layout.tsx` is never registered, so a newly added block returns 404 and renders
  as an empty skeleton — in production builds too. It compiles cleanly and fails only at
  runtime, so a passing build proves nothing. Retest by *adding a block and checking its fields
  render*.
- **The canvas passes `<Editor>` a cached `handlers` factory** (`src/editor/LayoutCanvas.tsx`).
  Craft.js keeps each drag's `Positioner` on a handler it builds inside a `useMemo`; React 19's
  production runtime discards that memo mid-drag and Craft's drop silently no-ops, so blocks
  won't drag/drop or reorder. It only bites a production `next build` — `next dev` looks fine and
  a green build proves nothing. Remove the cached factory and drag breaks only once deployed;
  retest by *dragging a block in a `next build && next start`*, not in dev.
- **A block has to be registered in four places** — `manifest.ts`, `views.tsx`, the `resolver`
  and `BLOCK_LIST` in `craft.tsx` (the component itself lives in `blocks/kit/`), and `VIEWS` in
  `RenderTree.tsx`. Miss one and it either cannot be added or renders nothing, with no error —
  `tests/unit/registration.test.ts` now fails when the four disagree.
- **Views must be pure.** They render on the server as well as in the editor; a hook makes the
  published page fail, not the canvas.
- **Postgres runs with `push: false`** and is managed by the committed migration. The migration
  matches the config as shipped — add a field and it is stale, so regenerate rather than edit.
- **Every site needs its own database.** Table names come from the config, so two sites in one
  database collide on `pages` immediately.
- **`NEXT_PUBLIC_SITE_URL` must be set** in production. Canonicals and `og:image` have to be
  absolute or they are ignored outright.
- **JSON-LD needs the CSP nonce**, because `script-src` covers every `<script>` element whatever
  its type.

## Schema changes in development

SQLite pushes automatically, but when a change is ambiguous — a new column that could be a
rename of an existing one — drizzle stops and asks. With stdin closed that is indistinguishable
from a hang: the dev server sits there and every request waits. If that happens, run a script
through `npx payload run` where the prompt is visible, or rebuild the dev database.

## How to verify work here

```bash
npm test                                 # 295 tests
npx tsc --noEmit && npx eslint src tests scripts
npm run check:migration                  # committed migration still matches the config
npm run seo:audit                        # against a local production build — the rendered-HTML check
# commerce races and abuse, end to end on the configured database
node --env-file=.env node_modules/payload/bin.js run scripts/verify-commerce-hardening.ts
```

No CI ships with the starter: a copy inherits every file, and a GitHub-specific pipeline —
especially one that seeds and audits *this* repo's example content — is process a copier should
choose, not opinion baked into the template. The commands above are the whole verification story;
wire them into whatever runs your own site.

Verify by rendering. Check the tags a crawler actually receives rather than the code that should
produce them, and **mutate the source to confirm a test bites** — several here passed while
covering nothing until they were made to fail on purpose.
