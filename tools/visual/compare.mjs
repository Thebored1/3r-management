// Side-by-side pixel comparison of a reference site and the local build.
//   node compare.mjs <referenceOrigin> <localOrigin> [paths] [widths]
//   node compare.mjs https://example.com http://localhost:3000 /,/about 390,1440
// Writes reference, local and diff PNGs plus report.json to ./out.
import { chromium } from "playwright-core";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { mkdir, writeFile } from "node:fs/promises";

const [ref, local, pathArg = "/", widthArg = "360,390,768,1024,1280,1440,1920"] = process.argv.slice(2);
if (!ref || !local) {
  console.error("usage: node compare.mjs <referenceOrigin> <localOrigin> [paths] [widths]");
  process.exit(2);
}
const widths = widthArg.split(",").map(Number);
const out = new URL("./out/", import.meta.url);
await mkdir(out, { recursive: true });

async function shoot(browser, url, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  try {
    const res = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
    if (!res?.ok()) throw new Error(`${url} returned ${res?.status()}`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      // Scroll through once so lazy images and reveal-on-scroll content load.
      for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const png = PNG.sync.read(await page.screenshot({ fullPage: true, animations: "disabled" }));
    return { png, overflow };
  } finally {
    await page.close();
  }
}

// Pads to a shared size, so a height mismatch counts as a difference.
function pad(src, width, height) {
  const dst = new PNG({ width, height });
  PNG.bitblt(src, dst, 0, 0, src.width, src.height, 0, 0);
  return dst;
}

const browser = await chromium.launch({ channel: "chrome" });
const report = [];
const jobs = pathArg.split(",").flatMap((p) => widths.map((w) => [p, w]));
async function worker() {
  for (let job; (job = jobs.shift()); ) {
    const [path, width] = job;
    try {
      const [a, b] = await Promise.all([ref, local].map((o) => shoot(browser, new URL(path, o).href, width)));
      const w = Math.max(a.png.width, b.png.width);
      const h = Math.max(a.png.height, b.png.height);
      const diff = new PNG({ width: w, height: h });
      const n = pixelmatch(pad(a.png, w, h).data, pad(b.png, w, h).data, diff.data, w, h, { threshold: 0.1 });
      const name = `${path.replace(/\W+/g, "_").replace(/^_|_$/g, "") || "home"}-${width}`;
      for (const [kind, png] of [["ref", a.png], ["local", b.png], ["diff", diff]])
        await writeFile(new URL(`${name}-${kind}.png`, out), PNG.sync.write(png));
      report.push({ path, width, diffPercent: +((100 * n) / (w * h)).toFixed(4), refHeight: a.png.height, localHeight: b.png.height, refOverflow: a.overflow, localOverflow: b.overflow });
    } catch (err) {
      report.push({ path, width, error: String(err.message ?? err) });
    }
  }
}
await Promise.all([worker(), worker()]);
await browser.close();
report.sort((x, y) => x.path.localeCompare(y.path) || x.width - y.width);
await writeFile(new URL("report.json", out), JSON.stringify(report, null, 2));
console.table(report);
process.exit(report.some((r) => r.error || r.diffPercent > 0) ? 1 : 0);
