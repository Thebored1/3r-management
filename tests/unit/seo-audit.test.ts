import { describe, it, expect } from "vitest";
import { decodeEntities, extractMeta, findDuplicates, textOf } from "../../scripts/seo-audit.mjs";

// ============================================================
// The audit's FAQ cross-check compares JSON-LD questions against
// the visible page text. React escapes an apostrophe in rendered
// text as `&#x27;` while the same character reaches the JSON-LD
// raw, so without decoding the comparison fails on correct
// content — and the audit gates deploys.
//
// These are the cases that were silently breaking builds.
// ============================================================

describe("decodeEntities", () => {
  it("decodes the escapes React emits in text", () => {
    expect(decodeEntities("What&#x27;s included")).toBe("What's included");
    expect(decodeEntities("What&#39;s included")).toBe("What's included");
    expect(decodeEntities("Design &amp; build")).toBe("Design & build");
    expect(decodeEntities("&quot;quoted&quot;")).toBe('"quoted"');
    expect(decodeEntities("&lt;tag&gt;")).toBe("<tag>");
  });

  it("decodes a curly apostrophe, which arrives as a numeric escape", () => {
    expect(decodeEntities("What&#8217;s included")).toBe("What’s included");
    expect(decodeEntities("What&#x2019;s included")).toBe("What’s included");
  });

  it("leaves an unknown named entity alone rather than guessing", () => {
    expect(decodeEntities("a &notreal; b")).toBe("a &notreal; b");
  });

  it("leaves ordinary text untouched", () => {
    expect(decodeEntities("nothing to decode")).toBe("nothing to decode");
  });
});

describe("textOf", () => {
  it("strips tags and decodes what is left", () => {
    const html = "<h2>What&#x27;s included</h2><p>Design &amp; build.</p>";
    expect(textOf(html)).toContain("What's included");
    expect(textOf(html)).toContain("Design & build");
  });

  it("finds a question that the renderer escaped", () => {
    // The shape the bug took: schema holds the raw character, the page holds
    // the escape, and `includes` reported the question as missing.
    const question = "What's included?";
    const rendered = "<h3>What&#x27;s included?</h3>";
    expect(textOf(rendered).includes(question)).toBe(true);
  });

  it("drops script contents, not just script tags", () => {
    // The failure this caught: the JSON-LD block was landing in the "page
    // text", so the FAQ cross-check compared the schema against itself and
    // could not fail on any page, for any content.
    const html = `
      <script type="application/ld+json">{"name":"A question nobody rendered"}</script>
      <h1>Visible</h1>
    `;
    const text = textOf(html);
    expect(text).toContain("Visible");
    expect(text).not.toContain("A question nobody rendered");
    expect(text).not.toContain("@type");
  });

  it("drops style and noscript contents too", () => {
    const html = "<style>.a{content:'hidden'}</style><noscript>fallback</noscript><p>real</p>";
    const text = textOf(html);
    expect(text).toContain("real");
    expect(text).not.toContain("hidden");
    expect(text).not.toContain("fallback");
  });

  it("still reports a question that genuinely is not on the page", () => {
    // The check has to keep biting — decoding must not turn it into a
    // comparison that always passes.
    const rendered = "<h3>Something else entirely</h3>";
    expect(textOf(rendered).includes("What's included?")).toBe(false);
  });
});

describe("extractMeta", () => {
  it("measures the title a search result shows, not the raw markup", () => {
    // The bug: an ampersand reaches the HTML as `&amp;`, so counting the source
    // scored an in-range title four chars over and warned on it. Length has to
    // be measured against the decoded text a person actually sees.
    const decoded = "Fast & Fresh Freight | Example Logistics";
    const { title } = extractMeta(`<title>Fast &amp; Fresh Freight | Example Logistics</title>`);
    expect(title).toBe(decoded);
    expect(title).not.toContain("&amp;");
    expect(title?.length).toBe(decoded.length);
  });

  it("decodes the description the same way", () => {
    const { description } = extractMeta(
      `<meta name="description" content="Pickup &amp; delivery, done right.">`,
    );
    expect(description).toBe("Pickup & delivery, done right.");
  });

  it("returns undefined when the tag is absent, so the missing-check still fires", () => {
    const { title, description } = extractMeta("<h1>No head here</h1>");
    expect(title).toBeUndefined();
    expect(description).toBeUndefined();
  });
});

describe("findDuplicates", () => {
  const page = (path: string, title: string, description: string) => ({
    url: `https://example.com${path}`,
    title,
    description,
  });

  it("finds a description repeated across pages", () => {
    // The usual cause: pages nobody wrote a description for, all falling back
    // to the site default. Each page passes its own checks; only the set
    // shows the problem.
    const found = findDuplicates([
      page("/a", "A", "The same description."),
      page("/b", "B", "The same description."),
      page("/c", "C", "Its own description."),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain("2 pages share the same meta description");
    expect(found[0].message).toContain("/a, /b");
  });

  it("finds a repeated title", () => {
    const found = findDuplicates([page("/a", "Same", "x"), page("/b", "Same", "y")]);
    expect(found).toHaveLength(1);
    expect(found[0].message).toContain("share the same title");
  });

  it("says nothing when every page is distinct", () => {
    expect(findDuplicates([page("/a", "A", "One."), page("/b", "B", "Two.")])).toEqual([]);
  });

  it("ignores pages that have no value at all", () => {
    // Missing is already reported per page; counting several as duplicates of
    // each other would report the same defect a second time.
    expect(findDuplicates([page("/a", "A", ""), page("/b", "B", "")])).toEqual([]);
  });

  it("treats values differing only in whitespace as the same", () => {
    const found = findDuplicates([page("/a", "Same ", "x"), page("/b", " Same", "y")]);
    expect(found).toHaveLength(1);
  });

  it("truncates a long value rather than printing the whole thing", () => {
    const long = "A".repeat(80);
    const found = findDuplicates([page("/a", long, "x"), page("/b", long, "y")]);
    expect(found[0].message).toContain("…");
    expect(found[0].message).not.toContain("A".repeat(60));
  });
});
