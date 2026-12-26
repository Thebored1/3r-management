// Drives the admin editor on a local build: open, select, type, save, publish, undo.
//   node --env-file=../../.env editor.mjs <localOrigin>
import { chromium } from "playwright-core"; import path from "node:path"; import fs from "node:fs";
const o = process.argv[2]; if (!/^http:\/\/localhost(:\d+)?$/.test(o)) throw new Error("local only");
const out = path.join(import.meta.dirname, "out/editor"); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }), c = await b.newContext({ viewport: { width: 1700, height: 1000 } }), g = await c.newPage(), errs = [];
// A hand is never still: keep moving a little before letting go. A drag that only
// works with a frozen pointer passes a naive test and fails every real editor.
const release = async (x, y) => { for (const d of [1, 0, 1, 0]) { await g.waitForTimeout(60); await g.mouse.move(x - d, y); } await g.waitForTimeout(200); await g.mouse.up(); await g.waitForTimeout(700); };
g.on("pageerror", (e) => errs.push(e.message.slice(0, 200))); g.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
const ok = (n, v, x = "") => { console.log(v ? "ok  " : "FAIL", n, x); if (!v) process.exitCode = 1; };
try {
  const login = await c.request.post(`${o}/api/users/login`, { data: { email: process.env.LOCAL_ADMIN_EMAIL, password: process.env.LOCAL_ADMIN_PASSWORD } }); ok("login", login.ok());
  const { docs } = await (await c.request.get(`${o}/api/pages?where[slug][equals]=home&depth=0`)).json(); const id = docs[0].id;
  await g.goto(`${o}/admin/collections/pages/${id}`, { waitUntil: "load" }); const cv = g.locator(".nb-canvas-root main"); await cv.locator(".elementor-heading-title").first().waitFor({ timeout: 20000 });
  await g.waitForTimeout(1200); await g.screenshot({ path: `${out}/1-open.png` });
  ok("canvas shows the design", (await cv.locator(".elementor-element").count()) > 100, `${await cv.locator(".elementor-element").count()} elements`);
  // Left alone, the page must be idle: a save loop once kept a whole core busy.
  const cdp = await c.newCDPSession(g); await cdp.send("Performance.enable"); const work = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
  await g.waitForTimeout(2500); const w = await work(); await g.waitForTimeout(2000); const busy = Math.round(((await work()) - w) / 0.02); ok("idle when nobody is editing", busy < 20, `${busy}% busy`);
  const bar = g.locator("body > .fixed", { has: g.getByTitle("Duplicate") }), press = async (t) => { await bar.getByTitle(t, { exact: true }).click(); await g.waitForTimeout(350); };
  const undo = async (n = 1) => { for (let i = 0; i < n; i++) { await g.getByTitle("Undo").click(); await g.waitForTimeout(150); } };
  const h = cv.locator("h2.elementor-heading-title").first(); await h.locator("[contenteditable]").click({ position: { x: 20, y: 20 } }); await g.waitForTimeout(400); await g.screenshot({ path: `${out}/2-selected.png` });
  ok("clicking selects the block", await g.getByText("Block settings").count() > 0); ok("toolbar appears", await bar.count() === 1);
  await g.keyboard.press("End"); await g.keyboard.type(" EDITED"); await g.waitForTimeout(800); ok("typing on the page", (await h.innerText()).includes("EDITED"), await h.innerText());

  const buttons = cv.locator(".elementor-widget-button"), words = async () => (await buttons.allInnerTexts()).slice(0, 3).map((t) => t.replace(/\s+/g, " ").trim());
  const n0 = await buttons.count(), w0 = await words(); await buttons.first().click(); await g.waitForTimeout(300);
  await press("Duplicate"); ok("duplicate", await buttons.count() === n0 + 1); await undo(); ok("undo removes the copy", await buttons.count() === n0);
  await buttons.first().click(); await press("Move down"); const w1 = await words(); ok("move down swaps the buttons", w1[0] === w0[1] && w1[1] === w0[0], JSON.stringify(w1)); await undo();
  ok("undo restores the order", JSON.stringify(await words()) === JSON.stringify(w0));

  // A real pointer drag, by the handle: production builds are where this can break.
  await buttons.first().click(); await g.waitForTimeout(300); const from = await bar.getByTitle("Drag to move").boundingBox(), to = await buttons.nth(1).boundingBox();
  await g.mouse.move(from.x + 20, from.y + 10); await g.mouse.down(); await g.mouse.move(from.x + 40, from.y + 30, { steps: 5 }); await g.mouse.move(to.x + to.width - 4, to.y + to.height / 2, { steps: 12 }); await release(to.x + to.width - 4, to.y + to.height / 2);
  const w2 = await words(); ok("drag reorders", w2[0] === w0[1] && w2[1] === w0[0], JSON.stringify(w2)); if (w2[0] !== w0[0]) await undo();

  const titles = cv.locator(".elementor-widget-heading"), t0 = await titles.count(), tile = g.locator("aside .grid > button", { hasText: /^Title$/ });
  await tile.scrollIntoViewIfNeeded(); await h.scrollIntoViewIfNeeded(); await g.waitForTimeout(300); const src = await tile.boundingBox(), dst = await h.boundingBox();
  await g.mouse.move(src.x + 20, src.y + 20); await g.mouse.down(); await g.mouse.move(src.x + 60, src.y + 30, { steps: 5 }); await g.mouse.move(dst.x + 60, dst.y + dst.height - 4, { steps: 12 }); await release(dst.x + 60, dst.y + dst.height - 4);
  ok("add a new block by dragging it in", await titles.count() === t0 + 1, `${t0} -> ${await titles.count()}`); if (await titles.count() > t0) await undo();

  await h.click({ position: { x: 20, y: 20 } }); await tile.click(); await g.waitForTimeout(500); ok("add a block with a click", await titles.count() === t0 + 1); await undo();

  const pic = cv.locator(".elementor-widget-image img:visible").first(); await pic.scrollIntoViewIfNeeded(); await pic.click(); await g.waitForTimeout(400); await g.screenshot({ path: `${out}/3-picture.png` });
  ok("photo has picker and alt text", await g.getByText("Alt text").count() > 0 && await g.locator("aside").getByRole("button", { name: /library|choose|replace|upload/i }).count() > 0);

  await g.getByRole("button", { name: /publish changes/i }).first().click(); await g.waitForTimeout(2500);
  const pub = await (await c.request.get(o + "/")).text(); ok("published page shows the edit", pub.includes("EDITED")); ok("gold word keeps its colour", /r3-ink-\d+">[^<]*models/.test(pub));
  await c.request.patch(`${o}/api/pages/${id}`, { data: { layout: docs[0].layout, _status: "published" } }); ok("test edit removed again", !(await (await c.request.get(o + "/")).text()).includes("EDITED"));

  const all = (await (await c.request.get(`${o}/api/pages?limit=50&depth=0&select[slug]=true`)).json()).docs;
  for (const p of all) { const at = errs.length; await g.goto(`${o}/admin/collections/pages/${p.id}`, { waitUntil: "load" }); await cv.locator(".elementor-element").first().waitFor({ timeout: 20000 }); await g.waitForTimeout(500); if (errs.length > at) ok(`open ${p.slug}`, false, errs[at]); }
  ok("every page opens in the editor", true, `${all.length} pages`);
} catch (e) { ok("run", false, e.message.split("\n")[0]); await g.screenshot({ path: `${out}/fail.png` }); }
console.log("page errors:", [...new Set(errs)].slice(0, 6)); await b.close();
