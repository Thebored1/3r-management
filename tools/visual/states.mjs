// Compares interactive states: performs the same action on both sites, then
// compares the viewport. node states.mjs <referenceOrigin> <localOrigin> [name filter]
import { chromium } from "playwright-core"; import pixelmatch from "pixelmatch"; import { PNG } from "pngjs"; import fs from "node:fs"; import path from "node:path";
const [ref, local, filter = ""] = process.argv.slice(2), out = path.join(import.meta.dirname, "out/states"); fs.mkdirSync(out, { recursive: true });
const D = "/bio-cng-plant-solutions-in-india", click = (s, n = 0) => async (g) => { await g.locator(s).nth(n).click(); };
const hover = (s, n = 0) => async (g) => { const l = g.locator(s).nth(n); await l.scrollIntoViewIfNeeded(); await l.hover(); };
const fillIn = async (g) => { await g.fill("[name=your-name]", "Test Person"); await g.fill("[name=your-email]", "test@example.com"); await g.selectOption("[name=enquiry-type]", "Investor"); await g.fill("[name=your-message]", "Hello"); await submit(g); };
const submit = async (g) => { await g.locator(".contact-form input[type=submit]").click(); };
const S = [
  ["phone-menu", "/", 390, click(".ekit_offcanvas-sidebar"), 2200], ["phone-menu-360", "/about-us", 360, click(".ekit_offcanvas-sidebar"), 2200],
  ["tablet-menu", "/", 1024, click(".elementskit-menu-hamburger"), 1500], ["tablet-menu-768", "/", 768, click(".elementskit-menu-hamburger"), 1500],
  ["team-popup", "/about-us", 1440, click(".ekit-team-popup"), 1300], ["team-popup-phone", "/about-us", 390, click(".ekit-team-popup"), 1300], ["team-popup-tablet", "/about-us", 768, click(".ekit-team-popup", 6), 1300],
  ...[1, 2, 3, 4, 5, 6].flatMap((i) => [[`tab-${i}`, "/solutions", 1440, click(".e-n-tab-title", i), 900, true], [`tab-${i}-phone`, "/solutions", 390, click(".e-n-tab-title", i), 900, true]]),
  ...[1, 4].map((i) => [`faq-${i}`, D, 1440, click("details summary", i), 900, true]), ["faq-phone", D, 390, click("details summary", 2), 900, true], ["faq-closed", D, 1440, click("details summary", 0), 900, true],
  ["hover-button", "/", 1440, hover("main .elementor-button, .elementor-771 .elementor-button"), 700], ["hover-card", "/", 1440, hover(".e-transform.elementor-widget-icon-box", 1), 900],
  ["hover-menu", "/", 1440, hover("a.ekit-menu-nav-link", 1), 700], ["hover-footer", "/", 1440, hover("footer .elementor-icon-list-item a, .elementor-98 .elementor-icon-list-item a", 4), 700],
  ["hover-team", "/about-us", 1440, hover(".profile-card", 2), 900], ["hover-journey", "/about-us", 1440, hover(".pt-item", 2), 900], ["hover-tab", "/solutions", 1440, hover(".e-n-tab-title", 3), 700], ["hover-project", "/projects", 1440, hover(".e-transform", 1), 900],
  ["form-focus", "/contact-us", 1440, click(".contact-form input", 0), 600], ["form-errors", "/contact-us", 1440, submit, 1500], ["form-errors-phone", "/contact-us", 390, submit, 1500], ["form-sent", "/contact-us", 1440, fillIn, 1500], ["form-sent-phone", "/contact-us", 390, fillIn, 1500], ["not-found", "/no-such-page", 1440, async () => {}, 300], ["not-found-phone", "/no-such-page", 390, async () => {}, 300],
].filter(([n]) => n.includes(filter));
const browser = await chromium.launch({ channel: "chrome" }); let bad = 0;
async function shot(origin, [j0, url, width, act, wait, full]) {
  const g = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await g.route(/google\./, (r) => r.abort());
    // Nothing is ever sent to the live site: both forms get a local reply, in the
    // shape Contact Form 7 and our own endpoint use.
    const sent = j0.includes("sent"), into = "#wpcf7-f1501-p1495-o1";
    await g.route(/contact-form-7\/v1\/contact-forms\/\d+\/feedback$/, (r) => r.fulfill({ json: { contact_form_id: 1501, into, posted_data_hash: "", ...(sent ? { status: "mail_sent", message: "Thank you for your message. It has been sent.", invalid_fields: [] }
      : { status: "validation_failed", message: "One or more fields have an error. Please check and try again.", invalid_fields: ["your-name", "your-email", "enquiry-type", "your-message"].map((field) => ({ field, message: "Please fill out this field.", idref: null, error_id: `wpcf7-f1501-p1495-o1-ve-${field}` })) }) } }));
    await g.route("**/api/forms/submit", (r) => r.fulfill({ json: { ok: true } }));
    await g.goto(origin + url, { waitUntil: "load" });
    await g.evaluate(async () => { await document.fonts.ready; const st = document.createElement("style"); st.textContent = "html{scroll-behavior:auto!important}"; document.head.append(st); document.querySelectorAll(".e-con.e-parent").forEach((e) => e.classList.add("e-lazyloaded")); });
    await g.waitForTimeout(2700); await act(g); await g.waitForTimeout(wait);
    if (full) { await g.mouse.move(2, 2); await g.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 450) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } await Promise.all([...document.images].filter((i) => i.getClientRects().length).map((i) => i.decode().catch(() => {}))); scrollTo(0, 0); }); await g.waitForTimeout(300); }
    return { y: await g.evaluate(() => Math.round(scrollY)), png: PNG.sync.read(await g.screenshot({ fullPage: Boolean(full), caret: "hide" })) };
  } finally { await g.close(); }
}
const jobs = [...S];
await Promise.all([0, 1].map(async () => { for (let j; (j = jobs.shift()); ) {
  try {
    const a = await shot(ref, j), b = await shot(local, j), w = Math.max(a.png.width, b.png.width), h = Math.max(a.png.height, b.png.height);
    const pad = (p) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(p, o, 0, 0, p.width, p.height, 0, 0); return o; }, d = new PNG({ width: w, height: h });
    const n = pixelmatch(pad(a.png).data, pad(b.png).data, d.data, w, h, { threshold: 0.1 }); if (n) bad++;
    for (const [k, p] of [["ref", a.png], ["local", b.png], ["diff", d]]) fs.writeFileSync(`${out}/${j[0]}-${k}.png`, PNG.sync.write(p));
    console.log(j[0].padEnd(20), n ? `${n}px ${((100 * n) / (w * h)).toFixed(3)}%` : "IDENTICAL", a.png.height !== b.png.height ? `height ${a.png.height} -> ${b.png.height}` : "", a.y !== b.y ? `scroll ${a.y} -> ${b.y}` : "");
  } catch (e) { bad++; console.log(j[0].padEnd(20), "ERROR", e.message.split("\n")[0]); }
} }));
await browser.close(); console.log(`${S.length - bad} of ${S.length} states identical`); process.exit(bad ? 1 : 0);
