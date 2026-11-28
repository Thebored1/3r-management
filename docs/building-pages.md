# Building pages the nextblocks way

For agents and developers. Editors arrange blocks and change their words, images and links in
the admin, but **a new kind of section is code**: someone writes the block, then editors use
it. This is how to build a page — or even a quick hand-coded mockup — so it is, or can
mechanically become, a page of editable blocks. "Adding a block" in the README has the wiring;
this is about shaping a design so it fits.

## 1. Use what exists first

1. **Existing blocks** (`src/blocks/manifest.ts`, or `GET /api/blocks`): Section, Columns, Row,
   Card, Heading, Text, ImageBlock, Button, … Most pages are an arrangement of these, posted as
   a block tree (see "Agents" in the README).
2. **A new block** only when the design needs markup these cannot produce: a carousel, an
   overlapping photo card, a bespoke header.

## 2. Think in sections

A page is a vertical stack of **self-contained sections; each bespoke section is one block**.
Draw the lines on the mockup before writing anything.

- **No wrapper shared between sections.** A block must render correctly on its own, in any
  order, on any page. If the mockup has one container around three sections, each block gets
  its own, and the outer spacing becomes a prop.
- **No CSS that couples sections**: no `.a + .b`, `.a ~ .b`, `:nth-child` across sections, no
  layout that only works because of its neighbour.
- **Page-level effects go through a block**, e.g. a data attribute on the block plus
  `body:has([data-…])` CSS, rather than a layout change only one page wants.

## 3. Everything visible is a prop

The view renders **only** from props; the mockup's content becomes the **defaults**.

| On the page | Prop |
| --- | --- |
| A line of text | `kind: "string"` (`"text"` for a paragraph, `"html"` for rich text) |
| A link | `kind: "url"` (scheme-checked; stays a text box) |
| An image / video | add `media: "image"` / `"video"` and edit it with `MediaControl` (upload or library). `tests/unit/editor-media.test.ts` fails without the hint |
| Alt text for an image | add a sibling string prop named `<key>Alt` (or `alt` beside a `src` image). The editor then shows an "Alt text" box right under the image, highlighted while empty, and fills it from the media library's alt when an image with alt text is picked (`altKeyFor`, `AltInput` in `src/editor/controls.tsx`). Leave it out only for decorative images such as section backgrounds |
| Repeated items (cards, slides, nav) | `kind: "list"` + `itemFields`, edited with `ListControl` (a field with `kind: "image"` gets the picker) |
| A variant | `kind: "enum"` + `options` |
| On / off | `kind: "boolean"` |
| A size or count | `kind: "number"` + `min` / `max` |

- Write a `description` for every prop and block. Agents read them, and list fields use them as
  labels.
- Lists are flat. Encode structure in a field (e.g. a `parent` label to build dropdowns) and
  manual line breaks in a marker character, not nested data.
- Icons: a fixed set of names in an `enum`, drawn in the view. Never ask editors for SVG.
- No content constants inside a view: a `const SLIDES = […]` in a view is a prop default.

## 4. Views are pure; interaction is an island

- Views render on the server **and** in the editor canvas: no hooks, no `"use client"`.
- Anything interactive (carousel, menu toggle, video) is a small client component fed by props.
  It must render sensibly with zero or one item, and inside the editor.
- Links and forms in the canvas are already neutralised by the editor (`src/editor/handlers.ts`).
  Don't add your own guards.

## 5. Styling

Core blocks style with inline values from their props (see the README), so every control is a
real slider or colour picker. A site with its own visual language may instead give its design
blocks one stylesheet per design. Scope every rule under the design's root class, and load the
file both in the site layout and in the editor canvas (`src/editor/LayoutCanvas.tsx`), or the
canvas won't match the page.

## 6. Verify

- `npx tsc --noEmit && npx eslint src tests scripts && npm test`;
  `tests/unit/registration.test.ts` fails if a block is missing from one of its four registries.
- Render it: compare against the mockup at desktop, tablet and phone widths.
- Open it in the editor. Every block selects on click, its fields show, images use the picker,
  and the block still looks right on another page.

## Hand-coding a mockup first?

Fine for speed, but build it so the port is mechanical:

- one component per section, no shared wrappers, CSS scoped per section;
- every string, image, link and list in a data object at the top of the section, shaped like the
  props it will become (`{ label, href, image }[]`, not JSX);
- interactive parts as separate client components that take that data;
- no page-level hacks (global CSS, layout edits). Express them as something a block can do.

Done that way, the port is moving the data objects into `manifest.ts` defaults and the JSX into
`views.tsx`.
