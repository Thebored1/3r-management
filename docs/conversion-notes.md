# 3R Management: how this site was built

A rebuild of https://www.3rmanagement.in (WordPress + Elementor) on nextblocks, matched pixel for
pixel. All 15 pages are CMS content; there are no code-only routes.

## Where things are

| What | Where |
| --- | --- |
| Design blocks (schema, views, interactive parts, editor side) | `src/blocks/site/` |
| Stylesheet, **generated** | `src/site/site.css` |
| Hand-written styles | `src/site/overrides.css` |
| Header and footer | `src/site/chrome.tsx`, layout in `chrome.json` (generated); links from Site Settings |
| Icons, image sizes, **generated** | `src/site/icons.json`, `src/site/media.json` |
| Page content for a new database | `src/seed/site/` (`pages.json` is generated) |
| Ready-made sections in the editor, **generated** | `src/site/sections.json` |
| Enquiry email | `src/lib/form-email.ts` |

**How styling works.** Every distinct look is one class, `s-<id>`, held in a block's `styleId`. It
carries all breakpoints (767px and 1024px) and works on any page. To make something that looks like an
existing block, duplicate that block. Rule order in `site.css` follows the original's stylesheet order,
because equal rules are settled by order; do not sort it.

## Comparing with the original

Tools are in `tools/visual` (own `package.json`; run `npm install` there). `out/` is not committed.

```bash
node tools/visual/mirror.mjs <cacheDir>                 # local copy of the original on :3056
node tools/visual/capture.mjs <shotsDir> 390,1440 <urls>  # reference screenshots
node tools/visual/diff.mjs <shotsDir> http://localhost:3000 all   # every page and width
node tools/visual/states.mjs http://localhost:3056 http://localhost:3000   # menus, tabs, hovers, form
node tools/visual/structure.mjs <refDir> http://localhost:3000    # element by element
node --env-file=.env tools/visual/editor.mjs http://localhost:3000   # the admin editor
node --env-file=.env tools/visual/newpage.mjs http://localhost:3000  # building a new page
```

Use a production build (`npm run build && npm start`). Never send test enquiries to the live site.

## Kept exactly as on the original, though they look like mistakes

- Footer "Wastewater" opens the waste collection page, and "Sanitation — Loop" opens Solutions.
- Contact, Projects and Urban Sanitation each have two main (h1) headings.
- Home, tablets: the menu button is pink (the old theme's default button colour).
- Home: the four platform cards have uneven heights and black dots instead of icons.
- Projects: the Silvassa card repeats the page introduction as its description.

All can be changed in `/admin`, except the menu button colour (`overrides.css`).

## For upstream (nextblocks)

Mechanisms fixed here that the starter still needs:

- **Security:** Next 16.3.0, Payload 3.87.1 and others have critical advisories. Upgraded here, with
  one fresh migration because the newer Payload changes the schema.
- **Editor save loop** (`LayoutCanvas.tsx`): saving re-rendered `<Editor>`, which rebuilt Craft's store
  and triggered another save, for as long as the page was open. Production builds only.
- **Lost drags** (`handlers.ts`): the drag in progress is shared between handlers.
- `upgrade-insecure-requests` is sent only for https sites; Safari applies it to localhost.
- Click-to-add in the insert panel, a floating block toolbar, and a canvas scaled to desktop width.
- Reply-to and escaped HTML in enquiry emails.

## Different on purpose

- Search descriptions, a share image and missing photo descriptions were added. None are visible.
- Addresses have no trailing slash; the old ones redirect.
- The menus and pop-ups close with Escape and work from the keyboard.
- The map pin symbol is an image, as WordPress drew it on most devices.
- The starter's shop is hidden and its endpoints are off.
