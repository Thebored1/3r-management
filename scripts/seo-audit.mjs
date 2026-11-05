// On-page SEO check against a running site.
//
//   node scripts/seo-audit.mjs http://localhost:3000
//   node scripts/seo-audit.mjs https://www.example.com
//
// Fetches every URL in sitemap.xml and checks the things that are invisible
// until they cost you: a page with no <h1> or several, images with no alt
// text, a missing description or canonical, a share card that will render
// blank, and structured data that fails to parse.
//
// Deliberately reads the rendered HTML rather than the source. These are
// properties of what a crawler receives, and the whole point is to catch the
// case where the code looks right and the output is not.
//
// Exits non-zero if anything failed, so it can gate a deploy.

import { pathToFileURL } from "node:url";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");

const problems = [];
const note = (url, level, message) => problems.push({ url, level, message });

async function get(url) {
  const res = await fetch(url, { redirect: "follow" });
  return { status: res.status, html: await res.text() };
}

/**
 * Text a reader actually sees.
 *
 * Two things have to happen, and both were missing:
 *
 * Script and style *contents* are removed, not just their tags. Stripping
 * `<[^>]+>` leaves everything between <script> and </script> behind — which
 * means the JSON-LD block lands in the "page text", and the FAQ cross-check
 * below finds every question in the schema because it is reading the schema.
 * The check could not fail, on any page, for any content.
 *
 * Then entities are decoded. React escapes an apostrophe in rendered text as
 * `&#x27;` while the same character reaches JSON-LD raw, so without this the
 * check swings the other way and reports questions as missing from the page
 * they are sitting on.
 */
export function textOf(html) {
  const withoutCode = html.replace(
    /<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,
    " ",
  );
  return decodeEntities(withoutCode.replace(/<[^>]+>/g, " "));
}

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    // An unknown named entity is left alone rather than guessed at — the
    // point is to stop false failures, not to be a full HTML parser.
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/**
 * The title and description a search result actually renders — decoded to the
 * text it displays, not the raw markup. An ampersand reaches the HTML as
 * `&amp;`, so measuring the source would score a 62-char title as 66 and warn
 * on a title that is in fact within range. Decoding here means the length
 * checks and the cross-page duplicate check both work on what a person sees.
 */
export function extractMeta(html) {
  const rawTitle = html.match(/<title[^>]*>(.*?)<\/title>/is)?.[1]?.trim();
  const rawDescription = html.match(
    /<meta\s+name="description"\s+content="([^"]*)"/i,
  )?.[1];
  return {
    title: rawTitle == null ? undefined : decodeEntities(rawTitle),
    description:
      rawDescription == null ? undefined : decodeEntities(rawDescription),
  };
}

async function checkPage(url, siteOrigin) {
  const { status, html } = await get(url);
  if (status !== 200) {
    note(url, "fail", `returned ${status}`);
    return;
  }

  // --- headings ---------------------------------------------------------
  const h1s = html.match(/<h1[\s>]/gi) ?? [];
  if (h1s.length === 0) note(url, "fail", "no <h1>");
  else if (h1s.length > 1) note(url, "warn", `${h1s.length} <h1> elements — should be one`);

  // --- images -----------------------------------------------------------
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = imgs.filter((tag) => !/\salt\s*=/i.test(tag));
  const emptyAlt = imgs.filter((tag) => /\salt\s*=\s*(""|'')/i.test(tag));
  if (noAlt.length) note(url, "fail", `${noAlt.length} of ${imgs.length} images have no alt attribute`);
  // Empty alt is correct for decoration, so it is worth seeing but not failing.
  if (emptyAlt.length) note(url, "info", `${emptyAlt.length} images have empty alt (decorative)`);

  // --- metadata ---------------------------------------------------------
  // Length is measured against the decoded text a browser and a search snippet
  // actually show — see extractMeta.
  const { title, description } = extractMeta(html);
  if (!title) note(url, "fail", "no <title>");
  else if (title.length > 65) note(url, "warn", `title is ${title.length} chars — truncated near 60`);

  if (!description) note(url, "fail", "no meta description");
  else if (description.length > 165)
    note(url, "warn", `description is ${description.length} chars — truncated near 155`);

  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i)?.[1];
  if (!canonical) note(url, "fail", "no canonical");
  else if (!/^https?:\/\//.test(canonical)) note(url, "fail", `canonical is not absolute: ${canonical}`);
  else {
    // Absolute is not the same as right. A build that never saw
    // NEXT_PUBLIC_SITE_URL emits perfectly well-formed localhost canonicals,
    // which is the failure this whole script exists to catch.
    const origin = new URL(canonical).origin;
    if (origin !== siteOrigin)
      note(url, "fail", `canonical points at ${origin}, but the site is served from ${siteOrigin}`);
  }

  // --- robots -----------------------------------------------------------
  // A page cannot both be offered to crawlers in the sitemap and ask them to
  // skip it. Search Console reports the pair as an error, and it usually
  // means the sitemap query and the meta tag disagree about the same field.
  const robots = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i)?.[1];
  if (robots && /\bnoindex\b/i.test(robots)) {
    note(url, "fail", "listed in sitemap.xml but carries noindex — the two contradict each other");
  }

  // --- share card -------------------------------------------------------
  const ogImage = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i)?.[1];
  if (!ogImage) note(url, "warn", "no og:image — shared links will have no preview card");
  else if (!/^https?:\/\//.test(ogImage)) note(url, "fail", `og:image is not absolute: ${ogImage}`);

  // The rest of the card. An og:image with no title renders as a picture with
  // the bare URL under it, which is worse than the plain link would have been.
  const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i)?.[1];
  if (!ogTitle) note(url, "warn", "no og:title — the share card falls back to the URL");

  const ogDescription = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i)?.[1];
  if (!ogDescription) note(url, "warn", "no og:description");

  const twitterCard = html.match(/<meta\s+name="twitter:card"\s+content="([^"]*)"/i)?.[1];
  if (!twitterCard) note(url, "warn", "no twitter:card — X renders a small card or none");

  // --- structured data --------------------------------------------------
  const ld = html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/is)?.[1];
  if (!ld) note(url, "warn", "no structured data");
  else {
    try {
      const graph = JSON.parse(ld)["@graph"] ?? [];
      // Schema that disagrees with the page is worse than none, so check the
      // questions actually appear in the text.
      const faq = graph.find((n) => n["@type"] === "FAQPage");
      if (faq) {
        // Whitespace is collapsed on both sides: replacing a tag with a space
        // splits a question that happens to be marked up mid-sentence.
        const collapse = (s) => s.replace(/\s+/g, " ").trim();
        const text = collapse(textOf(html));
        const missing = (faq.mainEntity ?? []).filter((q) => !text.includes(collapse(q.name)));
        if (missing.length)
          note(url, "fail", `${missing.length} FAQ questions in schema are not on the page`);
      }
    } catch {
      note(url, "fail", "structured data is not valid JSON");
    }
  }

  // Handed back so duplicates can be found across the whole set — the one
  // defect here that cannot be seen from a single page.
  return { url, title, description };
}

/**
 * Titles and descriptions repeated across pages.
 *
 * The most common real-world SEO defect, and invisible page by page: every
 * page passes its own checks while the set as a whole tells a search engine
 * these are the same document. Usually a description left to fall back to the
 * site default on pages nobody wrote one for.
 *
 * A warning rather than a failure — sometimes it is genuinely the right
 * answer, and a deploy gate that cries wolf gets switched off.
 */
export function findDuplicates(pages) {
  const found = [];

  for (const [field, label] of [
    ["title", "title"],
    ["description", "meta description"],
  ]) {
    const seen = new Map();
    for (const page of pages) {
      const value = page?.[field]?.trim();
      if (!value) continue;
      seen.set(value, [...(seen.get(value) ?? []), page.url]);
    }

    for (const [value, urls] of seen) {
      if (urls.length < 2) continue;
      const short = value.length > 50 ? `${value.slice(0, 50)}…` : value;
      found.push({
        url: urls[0],
        message: `${urls.length} pages share the same ${label} ("${short}") — ${urls
          .map((u) => new URL(u).pathname)
          .join(", ")}`,
      });
    }
  }

  return found;
}

// ---------------------------------------------------------------------------
// Run only when invoked directly, so the pure helpers above can be imported
// by a test without the audit firing network requests on import.

async function main() {
  const sitemap = await get(`${base}/sitemap.xml`);
  if (sitemap.status !== 200) {
    console.error(`sitemap.xml returned ${sitemap.status} — nothing to check`);
    process.exitCode = 1;
    return;
  }

  const urls = [...sitemap.html.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  console.log(`checking ${urls.length} URLs from sitemap.xml\n`);

  // The origin the site believes it lives at, taken from its own sitemap
  // rather than from the host being audited — those differ legitimately when
  // auditing a staging copy, and it is the site's own idea of itself that
  // canonicals and og:image are built from.
  const siteOrigin = urls.length ? new URL(urls[0]).origin : new URL(base).origin;

  // A localhost origin is only wrong when the site is being served from a
  // public one. Auditing a local build on a different port than it was built
  // for is ordinary practice, and failing that would train people to ignore
  // this line — which is the opposite of what a deploy gate is for.
  const isLocal = (origin) => /^https?:\/\/(localhost|127\.|\[::1\])/.test(origin);

  if (isLocal(siteOrigin) && !isLocal(base)) {
    note(
      `${base}/sitemap.xml`,
      "fail",
      `sitemap advertises ${siteOrigin} while serving from ${base} — NEXT_PUBLIC_SITE_URL was not set when this was built`,
    );
  }

  const pages = [];
  for (const url of urls) {
    // The sitemap carries public URLs; check whichever host was asked for.
    pages.push(await checkPage(url.replace(/^https?:\/\/[^/]+/, base), siteOrigin));
  }

  for (const dup of findDuplicates(pages.filter(Boolean))) {
    note(dup.url, "warn", dup.message);
  }

  const fails = problems.filter((p) => p.level === "fail");
  const warns = problems.filter((p) => p.level === "warn");
  const infos = problems.filter((p) => p.level === "info");

  for (const group of [fails, warns, infos]) {
    for (const p of group) {
      const tag = p.level === "fail" ? "FAIL" : p.level === "warn" ? "warn" : "note";
      console.log(`${tag}  ${p.url.replace(base, "") || "/"}  ${p.message}`);
    }
  }

  console.log(
    `\n${urls.length} pages — ${fails.length} failures, ${warns.length} warnings, ${infos.length} notes`,
  );
  // exitCode rather than process.exit(): killing the process while fetch's
  // sockets are still closing aborts the runtime on Windows, which reports a
  // failure code for a clean run. A gate that fails at random is worse than
  // no gate. Setting the code lets Node exit on its own once it is idle.
  process.exitCode = fails.length ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
