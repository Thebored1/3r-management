// Has the original site changed since it was copied? Compares content only
// (text, links, images, styles), ignoring tokens that differ on every load.
//   node drift.mjs <refDir>
import fs from "node:fs"; import crypto from "node:crypto"; import { load } from "cheerio";
const ref = process.argv[2], h = (s) => crypto.createHash("md5").update(s).digest("hex");
const print = (html) => { const $ = load(html); $("script,noscript,input[type=hidden]").remove(); return { body: h($("body").text().replace(/\s+/g, " ") + $("body [href],body [src]").map((_, e) => $(e).attr("href") ?? $(e).attr("src")).get().join()), css: $('link[rel="stylesheet"]').map((_, l) => $(l).attr("href")).get().filter((u) => /post-\d+\.css/.test(u)).sort() }; };
const get = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { signal: AbortSignal.timeout(25000) }); if (r.ok) return await r.text(); } catch {} await new Promise((r) => setTimeout(r, 4000)); } return null; };
const changed = [], failed = [], css = new Set();
for (const url of fs.readFileSync(`${ref}/urls.txt`, "utf8").trim().split("\n")) {
  const slug = new URL(url).pathname.replaceAll("/", "") || "home", now = await get(url); if (!now) { failed.push(slug); continue; }
  const a = print(fs.readFileSync(`${ref}/pages/${slug}.html`, "utf8")), b = print(now); if (a.body !== b.body) changed.push(slug); b.css.forEach((u) => css.add(u)); await new Promise((r) => setTimeout(r, 800));
}
for (const u of css) { const f = `${ref}/css/${new URL(u).pathname.slice(1).replaceAll("/", "__")}`, now = await get(u); if (!now) failed.push(u); else if (!fs.existsSync(f) || h(fs.readFileSync(f, "utf8")) !== h(now)) changed.push(u.split("/").pop()); }
const map = await get("https://www.3rmanagement.in/wp-sitemap-posts-page-1.xml"); if (map) for (const [, u] of map.matchAll(/<loc>([^<]+)/g)) if (!fs.readFileSync(`${ref}/urls.txt`, "utf8").includes(u)) changed.push(`new page ${u}`);
console.log(new Date().toLocaleTimeString(), changed.length ? `CHANGED: ${changed.join(", ")}` : "no changes", failed.length ? `(could not load: ${failed.join(", ")})` : ""); process.exit(changed.length ? 1 : 0);
