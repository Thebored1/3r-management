// Full-page reference screenshots: node capture.mjs <outDir> <widths> <url...>
import { chromium } from "playwright-core";
const [out, widths, ...urls] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome" });
const jobs = urls.flatMap((u) => widths.split(",").map((w) => [u, +w]));
async function worker() {
  for (let j; (j = jobs.shift()); ) {
    const [url, width] = j;
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await page.route(/google\./, (r) => r.abort());
      await page.goto(url, { waitUntil: "load", timeout: 40000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (let y = 0; y < document.documentElement.scrollHeight; y += 450) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); }
        // The end state a visitor reaches: every lazy background and image loaded.
        document.querySelectorAll(".e-con.e-parent").forEach((e) => e.classList.add("e-lazyloaded"));
        await Promise.all([...document.images].filter((i) => i.getClientRects().length).map((i) => i.decode().catch(() => {})));
        scrollTo(0, 0);
      });
      await page.waitForTimeout(2200);
      const name = new URL(url).pathname.replace(/\//g, "") || "home";
      await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: true });
      console.log(name, width, await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight].join("x")));
    } catch (e) { console.log("FAILED", url, width, e.message.split("\n")[0]); }
    await page.close();
  }
}
await Promise.all([worker(), worker()]);
await browser.close();
