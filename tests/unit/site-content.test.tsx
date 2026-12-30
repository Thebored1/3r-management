import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { SITE_GLOBALS, SITE_PAGES } from "@/seed/site";
import { compile, type DocNode } from "@/lib/doc";
import { RenderTree } from "@/render/RenderTree";
import chrome from "@/site/chrome.json";
import icons from "@/site/icons.json";

// The seeded site has to survive its own guard rails: nothing dropped or
// clamped on the way into the database, every file present, every link real.

const slugs = new Set(SITE_PAGES.map((p) => p.slug));
const walk = (n: DocNode, f: (n: DocNode) => void): void => {
  f(n);
  n.children?.forEach((c) => walk(c, f));
  Object.values(n.slots ?? {}).flat().forEach((c) => walk(c, f));
};
const strings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];

describe("seeded pages", () => {
  it.each(SITE_PAGES.map((p) => [p.slug, p] as const))("%s compiles without warnings and renders", (_, page) => {
    const { nodes, errors, warnings } = compile(page.layout as DocNode);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    const html = renderToStaticMarkup(<RenderTree data={JSON.stringify(nodes)} />);
    // Three pages carry two h1s, as on the original site.
    expect((html.match(/<h1[ >]/g) ?? []).length).toBeGreaterThan(0);
  });

  it("every image, icon and internal link exists", () => {
    const bad: string[] = [];
    const check = (where: string, n: DocNode) => {
      for (const s of strings(n.props)) {
        for (const file of s.match(/\/site\/[\w./-]+/g) ?? []) if (!existsSync(`public${file}`)) bad.push(`${where}: ${file}`);
        for (const href of [s, ...[...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1])]) {
          if (/^\/(?!site\/)[\w-]*(#[\w-]+)?$/.test(href) && !slugs.has(href.slice(1).split("#")[0] || "home")) bad.push(`${where}: ${href}`);
        }
      }
      const icon = n.props?.icon;
      if (icon && !(String(icon) in icons)) bad.push(`${where}: icon ${icon}`);
    };
    SITE_PAGES.forEach((p) => walk(p.layout as DocNode, (n) => check(p.slug, n)));
    [...chrome.header, ...chrome.footer].forEach((d) => walk(d as DocNode, (n) => check("chrome", n)));
    check("settings", { type: "x", props: SITE_GLOBALS });
    expect(bad).toEqual([]);
  });

  it("every page has a search description of a displayable length", () => {
    for (const p of SITE_PAGES) expect(p.description?.length, p.slug).toSatisfy((n: number) => n >= 70 && n <= 160);
  });

  it("every page has its own search title, not the captured WordPress default", () => {
    const titles = SITE_PAGES.map((p) => p.metaTitle ?? "");
    expect(new Set(titles).size).toBe(SITE_PAGES.length);
    for (const t of titles) expect(t).toMatch(/\| (3R|3R Management|Get In Touch|Integrated Waste Management Company in India|India's Integrated Waste Management Leader)$/);
  });
});
