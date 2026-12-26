import { describe, it, expect } from "vitest";
import { renderToStaticMarkup as html } from "react-dom/server";
import { RAccordionView, RBoxView, RButtonView, RIconCardView, RTextView, RTitleView } from "@/blocks/site/views";
import { SiteFooter, SiteHeader } from "@/site/chrome";
import { faqsFromNodes } from "@/lib/structured-data";
import { compile } from "@/lib/doc";

describe("site block views", () => {
  it("sanitises rich text at render, whatever is in the database", () => {
    const out = html(<RTextView html={'<p onclick="x()">Hi<script>alert(1)</script></p>'} />) + html(<RTitleView html={'<a href="javascript:x()">t</a>'} />);
    expect(out).not.toMatch(/onclick|<script|javascript:/);
  });
  it("keeps a background address inside its url()", () => {
    const out = html(<RBoxView bgImage={'/a.jpg"); background: url("https://evil.example/x'} />);
    expect(out).not.toContain('&quot;); background');
  });
  it("falls back from phone to tablet to desktop background", () => {
    const out = html(<RBoxView bgImage="/d.jpg" bgImageTablet="/t.jpg" />);
    expect(out).toContain("--r3-bg-mobile:url(&quot;/t.jpg&quot;)");
  });
  it("omits empty parts of a card and links the title only with an address", () => {
    const out = html(<RIconCardView title="A" description="" />);
    expect(out).not.toMatch(/icon-box-icon|description|<a/);
    expect(html(<RIconCardView title="A" href="/x" />)).toContain('<a href="/x">A</a>');
  });
  it("protects new-tab links", () => expect(html(<RButtonView text="Go" href="https://example.com" newTab />)).toContain('rel="noreferrer"'));
  it("gives a new question the look of the existing ones", () => {
    const out = html(<RAccordionView items={[{ question: "Q1", answer: "A1", styleIds: "s-a s-b s-c" }, { question: "Q2", answer: "A2", styleIds: "" }]} />);
    expect(out.match(/s-c/g)).toHaveLength(2);
  });
  it("publishes accordion questions as FAQ data", () => {
    const { nodes } = compile({ type: "RPage", children: [{ type: "RAccordion", props: { items: [{ question: "Q?", answer: "A.", styleIds: "" }] } }] });
    expect(faqsFromNodes(JSON.stringify(nodes))).toEqual([{ question: "Q?", answer: "A." }]);
  });
});

describe("header and footer", () => {
  it("use Site Settings for the menu, in both the bar and the phone menu", () => {
    const out = html(<SiteHeader menu={[{ label: "Only link", href: "/only" }]} cta={{ label: "Call", href: "/call" }} />);
    expect(out.match(/Only link/g)).toHaveLength(2);
    expect(out).not.toContain("Case Studies");
    expect(out).toContain('href="/call"');
  });
  it("fall back to the design's own links when settings are empty", () => {
    expect(html(<SiteHeader menu={[]} cta={null} />)).toContain("Case Studies");
    expect(html(<SiteFooter columns={[]} text="" />)).toContain("3R Management Ltd.");
  });
  it("escape footer text", () => expect(html(<SiteFooter columns={[{ title: "<img src=x>", links: [] }]} text="" />)).not.toContain("<img src=x>"));
});
