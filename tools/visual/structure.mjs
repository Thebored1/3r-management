// Compares our server HTML with the saved reference, element by element.
//   node structure.mjs <refDir> <localOrigin> [slug,...]
import fs from "node:fs"; import { load } from "cheerio"; import { execFileSync } from "node:child_process"; import os from "node:os"; import path from "node:path";
const [ref, local, only] = process.argv.slice(2);
// Elements the original gives no styles of their own have no class here.
const styled = new Set(fs.readFileSync(new URL("../../src/site/site.css", import.meta.url), "utf8").match(/s-[0-9a-f]{6,8}\b/g));
const IGNORE = /^(wp-image-\d+|elementor-invisible|no-js|init|mfp-hide|menu-item-\d+|menu-item-type-\w+|menu-item-object-\w+|ekit-template-[\w-]+|elementor-\d+|e-activated|zoom-anim-dialog|elementor-repeater-item-\w+|size-(full|large))$/;
const lines = ($, roots) => {
  const out = [];
  const walk = (n, d) => {
    if (n.type === "text") { const t = n.data.replace(/\s+/g, " ").trim(); if (t) out.push(" ".repeat(d) + JSON.stringify(t)); return; }
    if (n.type !== "tag" || ["script", "noscript"].includes(n.tagName)) return;
    const $n = $(n);
    if ($n.is(".elementskit-team-popup,.hidden-fields-container,.screen-reader-response,[name=company_website],.wpcf7-response-output,.wpcf7-spinner") || $n.children("[name=company_website]").length) return;
    if (n.tagName === "b" || n.tagName === "strong") { /* kept */ }
    const cls = ($n.attr("class") ?? "").split(/\s+/).filter((c) => c && !IGNORE.test(c)).map((c) => c.replace(/^elementor-element-([0-9a-f]{6,8})$/, "s-$1").replace(/^(s-[0-9a-f]{6,8})-\d+$/, "$1").replace(/^r3-ink-\d+$/, "")).filter((c) => c && !(/^s-[0-9a-f]{6,8}$/.test(c) && !styled.has(c)));
    const extra = n.tagName === "img" ? ` ${$n.attr("width")}x${$n.attr("height")} ${$n.attr("srcset") ? "srcset" : ""}` : n.tagName === "svg" ? ` ${$n.attr("viewbox") ?? $n.attr("viewBox")}` : "";
    out.push(`${" ".repeat(d)}${n.tagName}${[...new Set(cls)].sort().map((c) => "." + c).join("")}${extra}`);
    if (n.tagName !== "svg") $n.contents().each((_, c) => walk(c, d + 1));
  };
  roots.each((_, r) => $(r).children().each((_, c) => walk(c, 0)));
  return out;
};
const slugs = only ? only.split(",") : fs.readdirSync(`${ref}/pages`).map((f) => f.replace(".html", ""));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "structure-")); let bad = 0;
for (const slug of slugs) {
  const a = load(fs.readFileSync(`${ref}/pages/${slug}.html`, "utf8")), res = await fetch(`${local}/${slug === "home" ? "" : slug}`);
  if (!res.ok) { console.log(`${slug}: local returned ${res.status}`); bad++; continue; }
  const b = load(await res.text());
  const A = lines(a, a(".elementor").filter((_, e) => !a(e).parents(".elementor").length)), B = lines(b, b(".elementor").filter((_, e) => !b(e).parents(".elementor").length));
  fs.writeFileSync(`${tmp}/a`, A.join("\n") + "\n"); fs.writeFileSync(`${tmp}/b`, B.join("\n") + "\n");
  let diff = ""; try { execFileSync("diff", ["-U0", `${tmp}/a`, `${tmp}/b`]); } catch (e) { diff = String(e.stdout); }
  const changed = diff.split("\n").filter((l) => /^[+-](?![+-]{2} )/.test(l)); if (changed.length) bad++;
  console.log(`${slug}: ${A.length} nodes, ${changed.length ? changed.length + " differing lines" : "identical"}`);
  if (changed.length) console.log(changed.slice(0, only ? 80 : 6).map((l) => "   " + l.slice(0, 210)).join("\n"));
}
fs.rmSync(tmp, { recursive: true }); process.exit(bad ? 1 : 0);
