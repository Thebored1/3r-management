// Creates a page from ready-made sections, publishes it, checks it, removes it.
// Also tries dropdown menu links, then restores the menu. Local builds only.
//   node --env-file=.env tools/visual/newpage.mjs <localOrigin>
import { chromium } from "playwright-core"; import path from "node:path"; import fs from "node:fs";
const o = process.argv[2]; if (!/^http:\/\/localhost(:\d+)?$/.test(o)) throw new Error("local only");
const out = path.join(import.meta.dirname, "out/editor"); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 1700, height: 1000 } }), g = await c.newPage(), errs = [], slug = `editor-check-${Date.now()}`;
g.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); const ok = (n, v, x = "") => { console.log(v ? "ok  " : "FAIL", n, x); if (!v) process.exitCode = 1; };
const view = async (url, w, name) => { const p = await c.newPage(); await p.setViewportSize({ width: w, height: 900 }); const r = await p.goto(o + url); await p.waitForTimeout(700); const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.screenshot({ path: `${out}/${name}.png`, fullPage: true }); const n = await p.locator("main .e-parent").count(); await p.close(); return { status: r.status(), over, n }; };
await c.request.post(`${o}/api/users/login`, { data: { email: process.env.LOCAL_ADMIN_EMAIL, password: process.env.LOCAL_ADMIN_PASSWORD } });
const before = await (await c.request.get(`${o}/api/globals/site-settings?depth=0`)).json();
try {
  await g.goto(`${o}/admin/collections/pages/create`, { waitUntil: "load" }); const cv = g.locator(".nb-canvas-root main"), tops = cv.locator(".elementor > .elementor-element"); await tops.first().waitFor({ timeout: 20000 }); await g.waitForTimeout(1000);
  ok("a new page starts with three sections", await tops.count() === 3, `${await tops.count()}`); await g.fill("#field-title", "Editor check"); await g.fill("#field-slug", slug);
  const names = async () => tops.evaluateAll((els) => els.map((e) => e.className.match(/s-[0-9a-f]+/)[0]));
  const first = await names(); await tops.nth(1).locator(".elementor-icon-box-title").first().click(); await g.waitForTimeout(300);
  for (const name of ["Card and FAQ", "Four facts", "Dark card and text"]) { await g.locator("aside .grid > button", { hasText: new RegExp(`^${name}$`) }).click(); await g.waitForTimeout(700); }
  const now = await names(); ok("sections are added in order, below the selected one", now.length === 6 && now[1] === first[1] && now[5] === first[2], now.join(" "));
  await g.screenshot({ path: `${out}/5-new-page.png` }); await g.getByRole("button", { name: /^publish/i }).first().click(); await g.waitForTimeout(3000);
  for (const w of [1440, 390]) { const r = await view("/" + slug, w, `new-page-${w}`); ok(`published at ${w}px`, r.status === 200 && r.over <= 0, JSON.stringify(r)); }

  const items = before.header.items.map(({ label, href }, i) => ({ label, href, children: i ? [] : [{ label: "Bio-CNG / CBG", href: "/bio-cng-plant-solutions-in-india" }, { label: "Scientific Landfills", href: "/scientific-landfill-management" }] }));
  const set = await c.request.post(`${o}/api/globals/site-settings`, { data: { header: { ...before.header, items } } }); ok("save dropdown links", set.ok());
  const p = await c.newPage(); await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(o); const sub = p.locator(".menu-item .r3-submenu").first(); ok("dropdown hidden at rest", !(await sub.isVisible())); await p.locator("a.ekit-menu-nav-link").first().hover(); await p.waitForTimeout(400); ok("dropdown opens on hover", await sub.isVisible()); await p.screenshot({ path: `${out}/dropdown.png`, clip: { x: 0, y: 0, width: 1440, height: 260 } });
  await p.mouse.move(5, 800); await p.waitForTimeout(400); await p.locator("a.ekit-menu-nav-link").first().focus(); await p.waitForTimeout(400); ok("dropdown opens from the keyboard", await sub.isVisible());
  await p.setViewportSize({ width: 390, height: 900 }); await p.goto(o); await p.locator(".ekit_offcanvas-sidebar").click(); await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/dropdown-phone.png` }); ok("listed in the phone menu", await p.locator(".ekit-sidebar-group .r3-submenu").first().isVisible());
} catch (e) { ok("run", false, e.message.split("\n")[0]); await g.screenshot({ path: `${out}/fail.png` }); }
await c.request.post(`${o}/api/globals/site-settings`, { data: { header: before.header } });
const { docs } = await (await c.request.get(`${o}/api/pages?where[slug][equals]=${slug}&draft=true&depth=0`)).json(); for (const d of docs) await c.request.delete(`${o}/api/pages/${d.id}`);
ok("test page and menu links removed", (await c.request.get(`${o}/${slug}`)).status() === 404 && !(await (await c.request.get(o)).text()).includes("r3-submenu")); console.log("page errors:", [...new Set(errs)].slice(0, 5)); await b.close();
