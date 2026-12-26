// Pixel comparison against saved reference screenshots (capture.mjs).
//   node diff.mjs <refShotsDir> <localOrigin> [slugs|all] [widths] [outDir]
// The Google map is blanked in both: it is third-party and changes by itself.
import { chromium } from "playwright-core"; import pixelmatch from "pixelmatch"; import { PNG } from "pngjs"; import fs from "node:fs"; import path from "node:path";
const [ref, local, which = "all", ws = "360,390,768,1024,1280,1440,1920", outDir = path.join(import.meta.dirname, "out")] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const slugs = which === "all" ? [...new Set(fs.readdirSync(ref).map((f) => f.replace(/-\d+\.png$/, "")))] : which.split(",");
const jobs = slugs.flatMap((s) => ws.split(",").map((w) => [s, +w])), rows = [];
const browser = await chromium.launch({ channel: "chrome" });
const fill = (png, b) => { for (let y = Math.max(0, b.y); y < Math.min(png.height, b.y + b.h); y++) png.data.fill(255, (y * png.width + b.x) * 4, (y * png.width + Math.min(png.width, b.x + b.w)) * 4); };
const log = (r) => { rows.push(r); console.log([r.slug, r.width, r.pixels === 0 ? "IDENTICAL" : `${r.pixels}px ${r.percent}%`, r.height ?? "", r.rows ?? "", r.overflow ? `overflow ${r.overflow}` : "", r.errors].filter(Boolean).join("  ")); };
async function run() {
  for (let j; (j = jobs.shift()); ) {
    const [slug, width] = j, page = await browser.newPage({ viewport: { width, height: 900 } }), errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 160))); page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
    try {
      await page.route(/google\./, (r) => r.abort());
      const res = await page.goto(`${local}/${slug === "home" ? "" : slug}`, { waitUntil: "load", timeout: 40000 }); if (!res.ok()) throw new Error("status " + res.status());
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (let y = 0; y < document.documentElement.scrollHeight; y += 450) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); }
        // The end state a visitor reaches: every lazy background and image loaded.
        document.querySelectorAll(".e-con.e-parent").forEach((e) => e.classList.add("e-lazyloaded"));
        await Promise.all([...document.images].filter((i) => i.getClientRects().length).map((i) => i.decode().catch(() => {})));
        scrollTo(0, 0);
      });
      await page.waitForTimeout(2200);
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
      const map = await page.evaluate(() => [...document.querySelectorAll("iframe")].map((f) => { const r = f.getBoundingClientRect(); return { x: Math.floor(r.x), y: Math.floor(r.y + scrollY), w: Math.ceil(r.width) + 1, h: Math.ceil(r.height) + 1 }; }));
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const b = PNG.sync.read(await page.screenshot({ fullPage: true })), a = PNG.sync.read(fs.readFileSync(`${ref}/${slug}-${width}.png`));
      map.forEach((m) => { fill(a, m); fill(b, m); });
      const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height), pad = (p) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(p, o, 0, 0, p.width, p.height, 0, 0); return o; };
      const d = new PNG({ width: w, height: h }), n = pixelmatch(pad(a).data, pad(b).data, d.data, w, h, { threshold: 0.1 });
      let top = -1, bottom = -1;
      if (n) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d.data[i] === 255 && d.data[i + 1] === 0) { if (top < 0) top = y; bottom = y; break; } }
      const base = path.join(outDir, `${slug}-${width}`); for (const k of ["diff", "local"]) fs.rmSync(`${base}-${k}.png`, { force: true });
      if (n) { fs.writeFileSync(`${base}-diff.png`, PNG.sync.write(d)); fs.writeFileSync(`${base}-local.png`, PNG.sync.write(b)); }
      log({ slug: slug.slice(0, 34), width, pixels: n, percent: +((100 * n) / (w * h)).toFixed(3), height: a.height === b.height ? "same" : `${a.height} -> ${b.height}`, rows: n ? `${top}-${bottom}` : "", overflow: over, errors: errors[0] ?? "" });
    } catch (e) { log({ slug, width, errors: e.message.split("\n")[0] }); }
    await page.close();
  }
}
await Promise.all(Array.from({ length: 2 }, run)); await browser.close();
rows.sort((x, y) => x.slug.localeCompare(y.slug) || x.width - y.width); 
const exact = rows.filter((r) => r.pixels === 0).length; console.log(`${exact} of ${rows.length} pixel-identical`); process.exit(exact === rows.length ? 0 : 1);
