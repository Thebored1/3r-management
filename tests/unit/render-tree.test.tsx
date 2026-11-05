import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RenderTree } from "@/render/RenderTree";

/**
 * The renderer walks a node graph that comes out of the database, so it has
 * to survive a graph that is not a tree. Writes are validated now, but a
 * document saved before that, or reaching the table another way, would
 * otherwise recurse until the stack gives out — a 500 on every request for
 * the page, not a broken block.
 */
describe("RenderTree", () => {
  const node = (over: Record<string, unknown> = {}) => ({
    type: { resolvedName: "Section" },
    isCanvas: true,
    props: {},
    nodes: [],
    linkedNodes: {},
    hidden: false,
    ...over,
  });

  it("renders a normal tree", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ nodes: ["a"] }),
          a: node({ type: { resolvedName: "Heading" }, props: { text: "Hello", level: 1 } }),
        })}
      />,
    );
    expect(html).toContain("Hello");
  });

  it("stops at a cycle instead of recursing for ever", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ nodes: ["a"] }),
          a: node({ nodes: ["ROOT"] }),
        })}
      />,
    );
    expect(typeof html).toBe("string");
  });

  it("stops at a node that is its own child", () => {
    const html = renderToStaticMarkup(
      <RenderTree data={JSON.stringify({ ROOT: node({ nodes: ["ROOT"] }) })} />,
    );
    expect(typeof html).toBe("string");
  });

  it("survives a cycle through a slot", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ linkedNodes: { "col-0": "a" } }),
          a: node({ linkedNodes: { "col-0": "ROOT" } }),
        })}
      />,
    );
    expect(typeof html).toBe("string");
  });

  it("returns nothing for malformed JSON", () => {
    expect(renderToStaticMarkup(<RenderTree data="not json" />)).toBe("");
  });

  it("adds target and rel to a new-tab / nofollow Button link", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ nodes: ["b"] }),
          b: node({
            type: { resolvedName: "Button" },
            isCanvas: false,
            props: { href: "https://example.com", newTab: true, nofollow: true, label: "Go" },
          }),
        })}
      />,
    );
    expect(html).toContain('target="_blank"');
    expect(html).toMatch(/rel="[^"]*noopener[^"]*noreferrer[^"]*nofollow[^"]*"/);
  });

  it("renders a Links block as crawlable anchors and drops an unsafe item href", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ nodes: ["l"] }),
          l: node({
            type: { resolvedName: "Links" },
            isCanvas: false,
            props: {
              heading: "Related",
              items: [
                { label: "Services", href: "/services", description: "See services" },
                { label: "Bad", href: "javascript:alert(1)" },
              ],
            },
          }),
        })}
      />,
    );
    expect(html).toContain("Related");
    expect(html).toContain('href="/services"');
    expect(html).toContain("See services");
    // The render-time guard drops the unsafe href even though this tree was not
    // recompiled.
    expect(html).not.toContain("javascript:");
  });

  it("leaves a plain Button link without target or rel", () => {
    const html = renderToStaticMarkup(
      <RenderTree
        data={JSON.stringify({
          ROOT: node({ nodes: ["b"] }),
          b: node({
            type: { resolvedName: "Button" },
            isCanvas: false,
            props: { href: "/contact", label: "Go" },
          }),
        })}
      />,
    );
    expect(html).toContain('href="/contact"');
    expect(html).not.toContain("target=");
    expect(html).not.toContain("rel=");
  });
});
