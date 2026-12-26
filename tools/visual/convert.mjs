// Turns the saved reference pages into block trees, one stylesheet and an icon set.
//   node convert.mjs <refDir>
//
// Writes (all generated, do not hand-edit):
//   src/seed/site/pages.json     page trees for the seed
//   src/site/chrome.json         header and footer trees
//   src/site/icons.json          inline SVG icons by name
//   src/site/media.json          image dimensions and responsive variants
//   src/site/site.css            the design: pruned, scoped, one class per style
//
// Styling: the original styles each element through a page id plus an element id.
// Here each distinct style becomes one class (s-<id>), needing no page ancestor, so a
// block looks the same on any page. Specificity is unchanged: .r3-site replaces the
// page class and s-<id> replaces the element class.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { load } from "cheerio";
import postcss from "postcss";
import selParser from "postcss-selector-parser";

const ref = process.argv[2];
const root = path.resolve(import.meta.dirname, "../..");
const assets = JSON.parse(fs.readFileSync(`${ref}/asset-map.json`, "utf8"));
const md5 = (s) => crypto.createHash("md5").update(s).digest("hex");
// Collapses source whitespace but keeps non-breaking spaces, which are visible.
const squash = (s) => String(s ?? "").replace(/[ \t\r\n\f]+/g, " ");
const tidy = (s) => squash(s).replace(/^ | $/g, "");
const missing = new Set();

/* ---------------- urls ---------------- */

// A 4.4 MB PNG, replaced by a right-sized WebP of the same picture.
const LIGHTER = { "Gemini_Generated_Image_ykm475ykm475ykm4-scaled.png": "/site/2026-08/Gemini_Generated_Image_ykm475ykm475ykm4.webp" };
const asset = (u) => {
  if (!u) return "";
  if (LIGHTER[path.basename(u)]) return LIGHTER[path.basename(u)];
  if (assets[u]) return assets[u];
  if (/wp-content\/uploads/.test(u)) missing.add(u);
  return u;
};
const link = (u) => {
  if (u == null) return "";
  const m = tidy(u).match(/^https?:\/\/(?:www\.)?3rmanagement\.in(\/[^#?]*)?(\?[^#]*)?(#.*)?$/);
  if (!m) return tidy(u).replace(/(%20)+$/, "");
  return ((m[1] ?? "/").replace(/\/+$/, "") || "/") + (m[3] ?? "");
};

/* ---------------- pages ---------------- */

const files = fs.readdirSync(`${ref}/pages`).sort((a, b) => (a === "home.html" ? -1 : b === "home.html" ? 1 : a.localeCompare(b)));
const pages = files.map((f) => {
  const $ = load(fs.readFileSync(`${ref}/pages/${f}`, "utf8"));
  return { slug: f.replace(".html", ""), $, id: $("body").attr("class").match(/elementor-page-(\d+)/)[1] };
});

/* ---------------- styles: one class per distinct look ---------------- */

// Elementor left unfilled "{{VALUE}}" placeholders in; browsers drop those declarations.
const cssFile = (n) => fs.readFileSync(`${ref}/css/${n}`, "utf8").replace(/[\w-]+:\{\{\w+\}\};?/g, "").replace(/\}\{\}/g, "}");
const postFiles = fs.readdirSync(`${ref}/css`).filter((f) => /elementor__css__post-\d+/.test(f));
const ELEMENT = /\.elementor-element-([0-9a-f]{6,8})\b/;
const owned = new Map(); // `${post}/${element}` -> [{ at, sel, decls }]
const sharedRules = [];
const sharedSeen = new Set();
let kitCss = "";

for (const f of postFiles) {
  const post = f.match(/post-(\d+)/)[1];
  if (post === "6") { kitCss = cssFile(f); continue; }
  postcss.parse(cssFile(f)).walkRules((rule) => {
    if (rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
    const at = rule.parent.type === "atrule" ? `@${rule.parent.name}${rule.parent.params.startsWith("(") ? "" : " "}${rule.parent.params}` : "";
    const decls = rule.nodes.filter((n) => n.type === "decl").map((d) => `${d.prop}:${d.value}${d.important ? "!important" : ""}`).join(";");
    if (!decls) return;
    for (const raw of rule.selectors) {
      const sel = raw.trim().replaceAll(`.elementor-${post}`, ".r3-site");
      const el = sel.match(ELEMENT)?.[1];
      if (!el) {
        const key = `${at}|${sel}|${decls}`;
        if (!sharedSeen.has(key)) { sharedSeen.add(key); sharedRules.push({ at, sel, decls }); }
        continue;
      }
      const k = `${post}/${el}`;
      if (!owned.has(k)) owned.set(k, []);
      owned.get(k).push({ at, sel: sel.replaceAll(`.elementor-element-${el}`, ".§"), decls });
    }
  });
}

const looks = new Map(); // element id -> Map(hash -> class)
const lookRules = new Map(); // class -> rules
const lookPost = new Map(); // class -> stylesheet it came from
const backgrounds = new Map(); // class -> { base, tablet, mobile }
function styleFor(post, el) {
  const rules = owned.get(`${post}/${el}`);
  if (!rules) return "";
  // Background photos become editable: the CSS reads a variable, the block sets it.
  const bg = {};
  const out = rules.map((r) => {
    const decls = r.decls.replace(/background-image:url\(["']?([^"')]+)["']?\)/g, (_, u) => {
      const slot = !r.at ? "base" : /max-width:767/.test(r.at) ? "mobile" : /max-width:1024/.test(r.at) ? "tablet" : null;
      if (!slot || /:hover/.test(r.sel)) return `background-image:url(${asset(u)})`;
      bg[slot] = asset(u);
      return `background-image:var(--r3-bg-${slot})`;
    });
    return { ...r, decls };
  });
  const hash = md5(JSON.stringify(out));
  if (!looks.has(el)) looks.set(el, new Map());
  const byHash = looks.get(el);
  if (!byHash.has(hash)) {
    const cls = `s-${el}${byHash.size ? `-${byHash.size + 1}` : ""}`;
    byHash.set(hash, cls);
    lookRules.set(cls, out);
    lookPost.set(cls, post);
  }
  return { cls: byHash.get(hash), bg };
}

/* ---------------- icons, media, inline colours ---------------- */

const icons = {};
const iconByHash = new Map();
function icon($, svg, hint) {
  if (!svg.length) return "";
  const html = $.html(svg).replace(/\s+/g, " ").trim();
  const h = md5(html);
  if (iconByHash.has(h)) return iconByHash.get(h);
  const cls = svg.attr("class") ?? "";
  const known = cls.match(/(?:^|\s)(?:e-(?:fas|far|fab)-|icon-)([\w-]+)/)?.[1]?.toLowerCase();
  const base = (known ?? tidy(hint).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32)) || "icon";
  let name = base;
  for (let i = 2; icons[name]; i++) name = `${base}-${i}`;
  icons[name] = html;
  iconByHash.set(h, name);
  return name;
}

const media = {};
// Descriptions for photos the original leaves undescribed (for screen readers).
const ALT = {
  "cqcoq0cqcoq0cqco": "The Ecosmartly dashboard on a desktop monitor and a phone",
  "Biomass_transportation": "A truck loaded with straw bales leaving a biomass storage yard",
  "jn0cubjn0cubjn0c-1-2-2": "An operator monitoring a material recovery facility on screen, beside sorting conveyors",
  "Transportation-1": "Sanitation workers sweeping a street and loading a bin into a collection truck",
  "Anaerobic_digestion_facility": "An anaerobic digestion plant with green digester tanks and a gas holder",
  "Landfill_liner": "An engineer inspecting the liner, gravel and drainage pipes of an engineered landfill",
  "Municipal-waste-collection-1": "A 3R Management collection truck and crew emptying roadside bins",
};
const describe = (src, alt) => alt || Object.entries(ALT).find(([k]) => src.includes(k))?.[1] || "";
function image($, img) {
  const src = asset(img.attr("src"));
  media[src] ??= {
    width: Number(img.attr("width")) || undefined,
    height: Number(img.attr("height")) || undefined,
    srcSet: img.attr("srcset")?.split(/,\s+/).map((c) => { const [u, w] = c.trim().split(/\s+/); return `${asset(u)} ${w}`; }).join(", "),
    sizes: img.attr("sizes"),
    loading: img.attr("loading"),
  };
  return { src, alt: describe(src, img.attr("alt") ?? "") };
}

const inline = new Map(); // style attribute -> class
function html($, el) {
  const c = el.clone();
  c.find("[style]").each((_, e) => {
    const s = tidy($(e).attr("style")).replace(/;$/, "");
    if (!inline.has(s)) inline.set(s, `r3-ink-${inline.size + 1}`);
    $(e).removeAttr("style").addClass(inline.get(s));
  });
  c.find("a").each((_, e) => { $(e).attr("href", link($(e).attr("href"))); });
  return tidy(c.html());
}

/* ---------------- widgets ---------------- */

const unknown = new Map();
const common = ($, e, post) => {
  const cls = ($(e).attr("class") ?? "").split(/\s+/).filter(Boolean);
  const id = $(e).attr("data-id");
  const settings = JSON.parse($(e).attr("data-settings") ?? "{}");
  const style = styleFor(post, id);
  const type = $(e).attr("data-widget_type")?.split(".")[0];
  const wclass = cls.find((c) => /^elementor-widget-[a-z]/.test(c) && !/__width/.test(c) && !/^elementor-widget-(tablet|mobile)$/.test(c));
  return {
    style, type,
    props: {
      styleId: style ? style.cls : "",
      classes: cls.filter((c) => !["elementor-element", `elementor-element-${id}`, "elementor-widget", wclass, "elementor-invisible"].includes(c)).join(" "),
      ...($(e).attr("id") && !/^e-n-/.test($(e).attr("id")) ? { anchor: $(e).attr("id") } : {}),
      ...(settings._animation && settings._animation !== "none" ? { animation: settings._animation } : {}),
    },
  };
};
const childElements = ($, e) => $(e).children(".elementor-element").toArray();

function node($, e, post) {
  const { type, props, style } = common($, e, post);
  const $e = $(e);
  const one = (s) => $e.find(s).first();

  if ($e.attr("data-element_type") === "container") {
    const inner = $e.children(".e-con-inner");
    const holder = inner.length ? inner : $e;
    return {
      type: "RBox",
      props: {
        ...props,
        boxed: inner.length > 0,
        ...(style?.bg?.base ? { bgImage: style.bg.base } : {}),
        ...(style?.bg?.tablet ? { bgImageTablet: style.bg.tablet } : {}),
        ...(style?.bg?.mobile ? { bgImageMobile: style.bg.mobile } : {}),
      },
      children: childElements($, holder).map((c) => node($, c, post)),
    };
  }

  switch (type) {
    case "heading": {
      const h = one(".elementor-heading-title");
      return { type: "RTitle", props: { ...props, tag: h[0].tagName, html: html($, h) } };
    }
    case "text-editor":
      return { type: "RText", props: { ...props, html: html($, $e) } };
    case "icon-box": {
      const t = one(".elementor-icon-box-title"), d = one(".elementor-icon-box-description");
      const label = t.children().first();
      return {
        type: "RIconCard",
        props: {
          ...props,
          icon: icon($, one(".elementor-icon svg"), t.text()),
          title: t.length ? html($, label) : "",
          titleTag: t[0]?.tagName ?? "h3",
          href: label.is("a") ? link(label.attr("href")) : "",
          description: d.length ? html($, d) : "",
        },
      };
    }
    case "image": {
      const img = one("img");
      return { type: "RPicture", props: { ...props, ...image($, img), size: img.hasClass("size-full") ? "full" : "large", href: link(img.parent("a").attr("href")) } };
    }
    case "image-box": {
      const img = one("img");
      return {
        type: "RPictureCard",
        props: {
          ...props,
          ...(img.length ? image($, img) : { src: "", alt: "" }),
          href: link(img.parent("a").attr("href")),
          title: tidy(one(".elementor-image-box-title").text()),
          description: tidy(one(".elementor-image-box-description").text()),
        },
      };
    }
    case "button": {
      const a = one("a.elementor-button");
      return {
        type: "RButton",
        props: { ...props, text: tidy(one(".elementor-button-text").text()), href: link(a.attr("href")), newTab: a.attr("target") === "_blank", icon: icon($, one(".elementor-button-icon svg"), "button") },
      };
    }
    case "counter": {
      const n = one(".elementor-counter-number");
      return {
        type: "RCounter",
        props: {
          ...props,
          title: squash(one(".elementor-counter-title").text()),
          value: Number(n.attr("data-to-value")), duration: Number(n.attr("data-duration")),
          prefix: one(".elementor-counter-number-prefix").text(), suffix: one(".elementor-counter-number-suffix").text(),
        },
      };
    }
    case "icon-list":
      return {
        type: "RBullets",
        props: {
          ...props,
          icon: icon($, one(".elementor-icon-list-icon svg"), "bullet"),
          items: $e.find(".elementor-icon-list-item").toArray().map((li) => ({ text: tidy($(li).find(".elementor-icon-list-text").text()), href: link($(li).children("a").attr("href")) })),
        },
      };
    case "elementskit-icon-box":
      return { type: "RFeature", props: { ...props, icon: icon($, one("svg"), "feature"), title: tidy(one(".elementskit-info-box-title").text()), description: tidy(one(".box-body p").text()) } };
    case "elementskit-heading":
      return { type: "RSectionTitle", props: { ...props, text: tidy(one(".ekit-heading--title").text()) } };
    case "elementskit-team": {
      icon($, one(".ekit-team-modal-close svg"), "close");
      const img = image($, one(".profile-header img"));
      return { type: "RTeam", props: { ...props, photo: img.src, photoAlt: img.alt || tidy(one(".profile-title").text()), name: tidy(one(".profile-title").text()), role: tidy(one(".profile-designation").text()), bio: tidy(one(".ekit-team-modal-content").text()) } };
    }
    case "nested-accordion":
      icon($, one(".e-opened svg"), "minus");
      icon($, one(".e-closed svg"), "plus");
      return {
        type: "RAccordion",
        props: {
          ...props,
          items: $e.find(".e-n-accordion-item").toArray().map((d) => ({
            question: tidy($(d).find(".e-n-accordion-item-title-text").text()),
            answer: tidy($(d).find("[data-widget_type^=text-editor]").text()),
            styleIds: $(d).find("[data-id]").toArray().map((x) => common($, x, post).props.styleId || "-").join(" "),
          })),
        },
      };
    case "nested-tabs": {
      const panes = one(".e-n-tabs-content").children().toArray();
      return {
        type: "RTabs",
        props: {
          ...props,
          items: $e.find(".e-n-tab-title").toArray().map((b, i) => {
            const [title, subtitle = ""] = $(b).find(".e-n-tab-title-text").html().split(/<br\s*\/?>/).map((x) => tidy(load(x).text()));
            const id = $(b).attr("id");
            const pane = common($, panes[i], post).props;
            return { title, subtitle, anchor: /^e-n-/.test(id) ? "" : id, styleId: pane.styleId };
          }),
        },
        slots: Object.fromEntries(panes.map((p, i) => [`tab-${i}`, childElements($, p).map((c) => node($, c, post))])),
      };
    }
    case "html":
      if (one(".timeline").length) {
        return {
          type: "RRoadmap",
          props: {
            ...props,
            items: $e.find(".timeline-item").toArray().map((a) => ({
              stage: $(a).attr("class").replace("timeline-item", "").trim(), status: tidy($(a).find(".timeline-status").text()),
              title: tidy($(a).find("h3").text()), text: tidy($(a).find("p").text()),
            })),
          },
        };
      }
      return {
        type: "RJourney",
        props: {
          ...props,
          items: $e.find(".pt-item").toArray().map((a) => {
            const img = $(a).find("img");
            const im = img.length ? image($, img) : { src: "", alt: "" };
            return {
              image: im.src, imageAlt: im.alt, year: tidy($(a).find(".pt-year").text()), label: tidy($(a).find(".pt-label").text()),
              title: tidy($(a).find("h3").text()), text: tidy($(a).find(".pt-content > p").text()),
              tags: $(a).find(".pt-tags span").toArray().map((t) => tidy($(t).text())).join(" | "),
            };
          }),
        },
      };
    case "google_maps": {
      const u = new URL(one("iframe").attr("src"));
      return { type: "RMap", props: { ...props, address: u.searchParams.get("q"), zoom: Number(u.searchParams.get("z")) } };
    }
    case "shortcode":
      return {
        type: "RContactForm",
        props: {
          ...props,
          heading: tidy(one(".contact-form h3").text()),
          submitLabel: one("input[type=submit]").attr("value"),
          fields: $e.find(".form-group").toArray().filter((g) => $(g).find("label").length).map((g) => {
            const c = $(g).find("input,select,textarea").first();
            return {
              name: c.attr("name"), label: tidy($(g).find("label").text()), type: c[0].tagName === "input" ? c.attr("type") : c[0].tagName,
              placeholder: c.is("select") ? tidy(c.find("option").first().text()) : c.attr("placeholder") ?? "",
              required: c.attr("aria-required") === "true",
              options: c.is("select") ? c.find("option").toArray().slice(1).map((o) => tidy($(o).text())).join(" | ") : "",
            };
          }),
        },
      };
    case "ekit-nav-menu":
      return { type: "NavMenu", props: { ...props, items: $e.find("a.ekit-menu-nav-link").toArray().map((a) => ({ label: tidy($(a).text()), href: link($(a).attr("href")) })) } };
    case "elementskit-header-offcanvas": {
      const panel = $e.find(".elementor[data-elementor-id]").first();
      return {
        type: "OffCanvas",
        props: { ...props, openIcon: icon($, one(".ekit_offcanvas-sidebar svg"), "menu"), closeIcon: icon($, one(".ekit_close-side-widget svg"), "close") },
        children: childElements($, panel).map((c) => node($, c, panel.attr("data-elementor-id"))),
      };
    }
    case "elementskit-page-list":
      return {
        type: "PageList",
        props: {
          ...props,
          items: $e.find(".elementor-icon-list-item > a").toArray().map((a) => ({ label: tidy($(a).text()), href: link($(a).attr("href")), key: $(a).attr("class").match(/elementor-repeater-item-(\w+)/)?.[1] ?? "" })),
        },
      };
    case "elementskit-social-media":
      return {
        type: "SocialLinks",
        props: {
          ...props,
          items: $e.find("li").toArray().map((li) => {
            const a = $(li).children("a");
            return { label: a.attr("aria-label"), href: a.attr("href"), cls: a.attr("class"), key: $(li).attr("class").match(/elementor-repeater-item-(\w+)/)[1], icon: icon($, a.find("svg"), "social") };
          }),
        },
      };
    default:
      unknown.set(type, (unknown.get(type) ?? 0) + 1);
      return { type: "RText", props: { ...props, html: "" } };
  }
}

const rootsOf = ($, id) => childElements($, $(`.elementor.elementor-${id}`).first());
const chrome = { header: rootsOf(pages[0].$, "62").map((e) => node(pages[0].$, e, "62")), footer: rootsOf(pages[0].$, "98").map((e) => node(pages[0].$, e, "98")) };
const trees = pages.map(({ slug, $, id }) => ({
  slug,
  title: slug === "home" ? "Home" : tidy($("title").text()).replace(/ – 3R Management$/, ""),
  metaTitle: tidy($("title").text()),
  description: $('meta[name="description"]').attr("content") ?? "",
  layout: { type: "RPage", children: rootsOf($, id).map((e) => node($, e, id)) },
}));

/* ---------------- stylesheet ---------------- */

// States that only exist after a script has run, so no saved page contains them.
const DYNAMIC = /^(e-active|animated|fadeIn|fadeInRight|ekit_isActive|elementor-invisible|e-activated|active|mfp-[\w-]+|my-mfp-[\w-]+|ekit-team-modal|ekit-promo-popup|wpcf7-not-valid[\w-]*|wpcf7-response-output|wpcf7-spinner|submitting|sent|failed|invalid|r3-site|current-menu-item)$/;
const probe = load(pages.map(({ $ }) => $("body").html()).join("\n"));
probe("script,style").remove();
const POPUP = '<div class="mfp-bg my-mfp-slide-bottom ekit-promo-popup ekit-team-modal mfp-ready"></div><div class="mfp-wrap mfp-auto-cursor my-mfp-slide-bottom ekit-promo-popup ekit-team-modal mfp-ready"><div class="mfp-container mfp-s-ready mfp-inline-holder"><div class="mfp-content"><div class="zoom-anim-dialog elementskit-team-popup"></div></div></div></div>';
probe("body").append(POPUP).addClass(pages[0].$("body").attr("class"));
const usedCache = new Map();
function used(selector) {
  if (usedCache.has(selector)) return usedCache.get(selector);
  let keep = true;
  try {
    const plain = selParser((s) => {
      s.walkPseudos((p) => { if (p.value === ":root") p.replaceWith(selParser.tag({ value: "html" })); else p.remove(); });
      s.walkClasses((c) => { if (DYNAMIC.test(c.value)) c.remove(); });
      s.walkAttributes((a) => { if (!["class", "id", "type"].includes(a.attribute)) a.remove(); });
    }).processSync(selector);
    const cleaned = plain.trim().replace(/\s*([>+~])\s*/g, "$1").replace(/(^|[>+~ ])(?=[>+~ ]|$)/g, "$1*") || "*";
    keep = cleaned === "*" || probe(cleaned).length > 0;
  } catch { keep = true; }
  usedCache.set(selector, keep);
  return keep;
}

// html/body rules land on .r3-site; everything else is scoped beneath it at no
// extra specificity, so the design cannot leak into the admin.
function scope(selector) {
  const s = selector.trim();
  if (/^(html|body|:root)$/.test(s)) return ":where(.r3-site)";
  if (/^body(?=[.:#[])/.test(s)) return s.replace(/^body/, ":where(.r3-site)");
  if (/^(html|body|:root)\b\s*/.test(s)) return s.replace(/^(html|body|:root)\b/, ":where(.r3-site)");
  if (/^\.(elementor-kit-6|r3-site)\b/.test(s)) return s;
  return `:where(.r3-site) ${s}`;
}
const stats = { kept: 0, dropped: 0 };
function clean(css) {
  const tree = postcss.parse(css);
  tree.walkComments((c) => c.remove());
  tree.walkAtRules("charset", (a) => a.remove());
  tree.walkAtRules("font-face", (a) => a.remove());
  tree.walkRules((rule) => {
    if (rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
    const keep = rule.selectors.filter(used);
    stats.kept += keep.length; stats.dropped += rule.selectors.length - keep.length;
    if (!keep.length) { rule.remove(); return; }
    rule.selectors = keep.map(scope);
  });
  tree.walkDecls((d) => { d.value = d.value.replace(/url\((["']?)(https?:[^"')]+)\1\)/g, (_, q, u) => `url(${asset(u)})`); });
  tree.walkAtRules((a) => { if (a.nodes && !a.nodes.length) a.remove(); });
  return tree.toString();
}

// Stylesheets in the order the original pages load them.
const order = [];
for (const { $ } of pages) {
  let at = -1;
  $('link[rel="stylesheet"]').each((_, l) => {
    const n = $(l).attr("href").replace(/https?:\/\/[^/]+\//, "").replace(/\?.*/, "").replace(/\//g, "__");
    if (!fs.existsSync(`${ref}/css/${n}`) || /google-fonts/.test(n)) return;
    const i = order.indexOf(n);
    if (i >= 0) { at = i; return; }
    order.splice(++at, 0, n);
  });
}
const wpInline = pages[0].$;
const parts = [];
const add = (name, css) => { if (css.trim()) parts.push(`/* ${name} */\n${css.trim()}`); };

const fontCss = ["montserrat", "roboto"].map((f) => cssFile(`wp-content__uploads__elementor__google-fonts__css__${f}.css`)).join("\n");
const faces = [...fontCss.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face\s*\{[^}]+\})/g)].filter((m) => /^(latin|math|symbols)/.test(m[1]) && (/font-style:\s*normal/.test(m[2]) || /Roboto/.test(m[2])) && /font-weight:\s*(300|400|500|600|700)/.test(m[2]));
add("fonts", faces.map((m) => m[2].replace(/url\(([^)]+)\)/, (_, u) => `url(${asset(u)})`)).join("\n"));

const rulesToCss = (rules) => {
  let out = "", at = "";
  for (const r of rules) {
    if (r.at !== at) { if (at) out += "}"; if (r.at) out += `${r.at}{`; at = r.at; }
    out += `${r.sel}{${r.decls}}`;
  }
  return out + (at ? "}" : "");
};
const byMedia = (rules) => {
  // Same source order as the original: base, then min-width, tablet, mobile.
  const rank = (a) => (!a ? 0 : /min-width/.test(a) && !/max-width/.test(a) ? 1 : /max-width:1024/.test(a) ? 2 : 3);
  return rules.map((r, i) => [r, i]).sort((a, b) => rank(a[0].at) - rank(b[0].at) || a[1] - b[1]).map(([r]) => r);
};

wpInline("head style").each((_, s) => {
  const id = wpInline(s).attr("id") ?? "";
  if (/img-auto-sizes|global-styles/.test(id)) add(id, clean(wpInline(s).text()));
});
const group = (rules) => rules.reduce((out, r) => {
  const last = out[out.length - 1];
  if (last && last.at === r.at && last.decls === r.decls) last.sel += `,${r.sel}`;
  else out.push({ ...r });
  return out;
}, []);
const elementOf = (cls) => cls.match(/^s-([0-9a-f]+)/)[1];
const looksOf = (test) => [...lookRules].filter(([cls]) => test(lookPost.get(cls))).map(([cls, rules]) => rulesToCss(group(byMedia(rules.filter((r) => used(r.sel.replaceAll("§", `elementor-element-${elementOf(cls)}`)))).map((r) => ({ ...r, sel: r.sel.replaceAll("§", cls) }))))).join("\n");
// Emitted in the order the original loads them, because equal rules are settled
// by order: page, widgets, header, footer, phone menu, then the site-wide kit.
const PAGE = new Set(pages.map((p) => p.id));
const SHARED = { 62: "header", 98: "footer", 1828: "phone menu" };
let pageDone = false;
for (const n of order) {
  const post = n.match(/post-(\d+)/)?.[1];
  if (post === "6") add("design tokens", clean(kitCss));
  else if (SHARED[post]) add(SHARED[post], looksOf((p) => p === post));
  else if (PAGE.has(post)) {
    if (pageDone) continue;
    pageDone = true;
    add("widget defaults", rulesToCss(byMedia(sharedRules.filter((r) => used(r.sel)))));
    add("page blocks", looksOf((p) => PAGE.has(p)));
  } else add(n.split("__").slice(-3).join("/"), clean(cssFile(n)));
}
// The original leaves its last block open; close it the way a browser does at end of file.
const custom = wpInline("style#wp-custom-css").text().replace(/\/\*[\s\S]*?\*\//g, "");
const open = custom.split("{").length - custom.split("}").length;
add("custom", clean(custom + "}".repeat(Math.max(0, open))));
add("inline colours", [...inline].map(([s, c]) => `.r3-site .${c}{${s}}`).join("\n"));

let css = parts.join("\n\n").replaceAll("../img/cross-out.svg", "/site/cross-out.svg");
const tree = postcss.parse(css);
const names = new Set([...css.matchAll(/animation(?:-name)?:\s*([^;}]+)/g)].flatMap((m) => m[1].split(/[\s,]+/)).concat("fadeIn", "fadeInRight"));
tree.walkAtRules(/keyframes$/, (a) => { if (!names.has(a.params.trim())) a.remove(); });
css = `/* Generated by tools/visual/convert.mjs. Do not edit: change the converter or add rules to overrides.css. */\n${tree.toString()}\n`;

/* ---------------- ready-made sections for the editor ---------------- */

const LOREM = "Write a short paragraph here. Two or three sentences work best in this space.";
const blank = (n) => {
  const p = { ...n.props };
  if (n.type === "RTitle") p.html = p.html.includes("r3-ink") ? p.html.replace(/>[^<]+</, ">gold words<").replace(/^[^<]*/, "Your heading with ") : "Your heading";
  if (n.type === "RText") p.html = p.html.startsWith("<h6") ? "<h6>Label</h6>" : `<p>${LOREM}</p>`;
  if (n.type === "RIconCard") { if (p.title) p.title = "Your title"; if (p.description) p.description = "A line that supports the title."; }
  if (n.type === "RAccordion") p.items = p.items.slice(0, 3).map((i, k) => ({ ...i, question: `Question ${k + 1}?`, answer: "The answer." }));
  delete p.anchor;
  return { ...n, props: p, ...(n.children ? { children: n.children.map(blank) } : {}) };
};
const section = (slug, id) => { const page = trees.find((t) => t.slug === slug); const found = page.layout.children.find((c) => c.props.styleId.startsWith(`s-${id}`)); if (!found) throw new Error(`no section ${id} on ${slug}`); return blank(found); };
const DETAIL = "bio-cng-plant-solutions-in-india";
const sections = [
  ["Banner", section(DETAIL, "1fe6420")], ["Text and photo", section(DETAIL, "17a3e5e")], ["Dark card and text", section(DETAIL, "205dd63")],
  ["Card and FAQ", section(DETAIL, "71ac4f1")], ["Four facts", section("home", "35a5395")], ["Call to action", section("home", "74baaf5")],
].map(([name, tree]) => ({ name, tree }));

/* ---------------- write ---------------- */

const write = (p, data) => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data, null, 1) + "\n"); };
write("src/seed/site/pages.json", trees);
write("src/site/chrome.json", chrome);
write("src/site/sections.json", sections);
write("src/site/icons.json", icons);
write("src/site/media.json", media);
write("src/site/site.css", css);

let count = 0;
const tally = (n) => { count++; (n.children ?? []).forEach(tally); Object.values(n.slots ?? {}).flat().forEach(tally); };
trees.forEach((t) => tally(t.layout));
console.log(`${trees.length} pages, ${count} blocks, ${lookRules.size} styles from ${owned.size}, ${Object.keys(icons).length} icons, ${Object.keys(media).length} images`);
console.log(`css ${(css.length / 1024).toFixed(0)} KB, selectors kept ${stats.kept}, dropped ${stats.dropped}`);
console.log("inline styles", [...inline]);
console.log("unknown widgets", [...unknown], "missing assets", [...missing]);
console.log("remote urls left in css", [...new Set([...css.matchAll(/url\((?!data:|\/site)[^)]{0,90}/g)].map((m) => m[0]))]);
console.log("attribute selectors kept", [...new Set([...css.matchAll(/\[data-[^\]]+\]/g)].map((m) => m[0]))].slice(0, 20));
