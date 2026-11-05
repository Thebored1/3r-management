import { describe, it, expect } from "vitest";
import { sanitizeHtml } from "@/lib/doc";

/**
 * These are the cases that matter most in the project.
 *
 * Rich-text HTML reaches `dangerouslySetInnerHTML`, and it can be written over
 * the REST API by an editor or by an agent acting on something it read, so it
 * is untrusted input. A regression here is stored XSS, not a cosmetic bug.
 *
 * Written as "this payload must not survive" rather than "the output equals
 * this exact string": the scrub is allowed to change how it renders safe
 * markup, but it is never allowed to let script through.
 */
describe("sanitizeHtml", () => {
  const executes = (html: string) =>
    /<\s*script/i.test(html) ||
    /\son[a-z]+\s*=/i.test(html) ||
    /javascript:/i.test(html);

  describe("strips anything that can execute", () => {
    const attacks = [
      ["script tag", `<p>hi</p><script>alert(1)</script>`],
      ["script with attributes", `<script type="text/javascript">alert(1)</script>`],
      ["uppercase tag", `<SCRIPT>alert(1)</SCRIPT>`],
      ["whitespace in tag", `<  script >alert(1)</  script >`],
      ["self-closing script", `<script src="//evil.example/x.js" />`],
      ["inline handler", `<p onclick="alert(1)">click</p>`],
      ["handler, single quotes", `<p onmouseover='alert(1)'>hover</p>`],
      ["handler, unquoted", `<p onload=alert(1)>x</p>`],
      ["javascript: href", `<a href="javascript:alert(1)">x</a>`],
      ["javascript: with spacing", `<a href = 'javascript:alert(1)'>x</a>`],
      ["img onerror", `<img src="x" onerror="alert(1)">`],
      ["iframe", `<iframe src="//evil.example"></iframe>`],
      ["object", `<object data="//evil.example"></object>`],
      ["embed", `<embed src="//evil.example">`],
      ["form", `<form action="//evil.example"><input name="a"></form>`],
      ["style tag", `<style>body{display:none}</style>`],
      ["svg with handler", `<svg onload="alert(1)"></svg>`],
      ["body onload", `<body onload="alert(1)">x</body>`],
    ] as const;

    for (const [name, payload] of attacks) {
      it(name, () => {
        const out = sanitizeHtml(payload);
        expect(executes(out), `survived: ${out}`).toBe(false);
      });
    }
  });

  describe("keeps legitimate formatting", () => {
    it("keeps allowed tags", () => {
      const out = sanitizeHtml("<p>A <strong>bold</strong> and <em>italic</em> line.</p>");
      expect(out).toContain("<strong>");
      expect(out).toContain("<em>");
      expect(out).toContain("bold");
    });

    it("keeps ordinary links", () => {
      const out = sanitizeHtml(`<a href="/contact">Contact</a>`);
      expect(out).toContain("Contact");
      expect(out).toContain("/contact");
    });

    it("keeps the text of a disallowed tag rather than dropping the content", () => {
      // The wrapper goes; the words the editor typed stay.
      expect(sanitizeHtml("<marquee>Still here</marquee>")).toContain("Still here");
    });

    it("leaves plain text untouched", () => {
      expect(sanitizeHtml("No markup at all")).toBe("No markup at all");
    });

    it("preserves non-ASCII copy", () => {
      // Currency symbols, accents and typographic dashes all survive: mangling
      // any of them would be visible on the page, not just in the markup.
      expect(sanitizeHtml("<p>€15 – €30 · café</p>")).toContain("€15 – €30 · café");
    });
  });

  describe("degenerate input", () => {
    it("handles an empty string", () => {
      expect(sanitizeHtml("")).toBe("");
    });

    it("does not throw on null or undefined", () => {
      // Called from hooks where the field may be absent.
      expect(sanitizeHtml(null as unknown as string)).toBe("");
      expect(sanitizeHtml(undefined as unknown as string)).toBe("");
    });

    it("is idempotent", () => {
      const once = sanitizeHtml(`<p onclick="alert(1)">hi</p><script>x</script>`);
      expect(sanitizeHtml(once)).toBe(once);
    });
  });
});

/**
 * URL schemes, checked as an allowlist.
 *
 * The original filter looked for the literal text `javascript:` and was
 * beaten three separate ways: an entity-encoded first letter, a tab inside
 * the scheme, and `data:`, which it never considered at all. A browser
 * resolves entities and ignores control characters before it decides what
 * scheme it is looking at, so the check has to do the same.
 */
describe("URL schemes", () => {
  const hasUrl = (html: string) => /\s(href|src)\s*=/i.test(html);

  describe("drops the attribute entirely", () => {
    const attacks = [
      ["plain javascript:", `<a href="javascript:alert(1)">x</a>`],
      ["decimal entity", `<a href="&#106;avascript:alert(1)">x</a>`],
      ["hex entity", `<a href="&#x6a;avascript:alert(1)">x</a>`],
      ["entity without semicolon", `<a href="&#106avascript:alert(1)">x</a>`],
      ["tab inside the scheme", `<a href="java\tscript:alert(1)">x</a>`],
      ["newline inside the scheme", `<a href="java\nscript:alert(1)">x</a>`],
      ["leading NUL", `<a href="${String.fromCharCode(0)}javascript:alert(1)">x</a>`],
      ["data: url", `<a href="data:text/html,<b>x</b>">x</a>`],
      ["vbscript:", `<a href="vbscript:msgbox(1)">x</a>`],
      ["file:", `<a href="file:///etc/passwd">x</a>`],
      ["mixed case and padding", `<a href="  JaVaScRiPt:alert(1)">x</a>`],
    ] as const;

    for (const [name, payload] of attacks) {
      it(name, () => {
        expect(hasUrl(sanitizeHtml(payload))).toBe(false);
      });
    }
  });

  describe("keeps what a link legitimately needs", () => {
    const safe = [
      ["absolute https", `<a href="https://example.com/a">x</a>`],
      ["absolute http", `<a href="http://example.com/a">x</a>`],
      ["root-relative", `<a href="/about">x</a>`],
      ["relative", `<a href="about/us">x</a>`],
      ["anchor", `<a href="#section">x</a>`],
      ["protocol-relative", `<a href="//example.com/a">x</a>`],
      ["mailto", `<a href="mailto:hello@example.com">x</a>`],
      ["tel", `<a href="tel:+15550100">x</a>`],
      ["query and fragment", `<a href="/a?b=1&amp;c=2#d">x</a>`],
    ] as const;

    for (const [name, payload] of safe) {
      it(name, () => {
        expect(hasUrl(sanitizeHtml(payload))).toBe(true);
      });
    }
  });
});

/**
 * A ">" inside an attribute value used to end the tag as far as the scrub was
 * concerned, leaving every attribute after it untouched as plain text — which
 * a browser then parsed straight back into the same element. One angle
 * bracket in an href was enough to carry an onclick through intact.
 */
describe("an angle bracket inside an attribute value", () => {
  it("does not smuggle a handler past the scrub", () => {
    const out = sanitizeHtml(`<a href="x>" onclick="alert(1)">x</a>`);
    expect(/\son[a-z]+\s*=/i.test(out)).toBe(false);
  });

  it("does not smuggle a javascript: url past it either", () => {
    const out = sanitizeHtml(`<a href="javascript:alert(1)>">x</a>`);
    expect(/javascript:/i.test(out)).toBe(false);
  });

  it("still strips a disallowed tag hidden behind one", () => {
    const out = sanitizeHtml(`<a href="x>" onmouseover="alert(1)"><script>alert(2)</script></a>`);
    expect(/<\s*script/i.test(out)).toBe(false);
    expect(/\son[a-z]+\s*=/i.test(out)).toBe(false);
  });
});
