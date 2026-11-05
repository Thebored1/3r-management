import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Breadcrumbs } from "@/components/Breadcrumbs";

/**
 * The whole point of the visible breadcrumb is crawlable <a> ancestor links —
 * BreadcrumbList JSON-LD gives a crawler nothing to follow. These pin that the
 * component emits real anchors, marks the current page as non-link, and stays
 * in step with breadcrumbTrail (home → nothing, missing ancestor → skipped).
 */
describe("Breadcrumbs", () => {
  it("renders crawlable ancestor links and the current page as text", () => {
    const html = renderToStaticMarkup(
      <Breadcrumbs slug="services/design" pageTitle="Design" knownSlugs={["services"]} />,
    );
    expect(html).toContain('aria-label="Breadcrumb"');
    expect(html).toContain('href="/"'); // Home
    expect(html).toContain('href="/services"'); // ancestor
    expect(html).not.toContain('href="/services/design"'); // current is not a link
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Design");
  });

  it("renders nothing on the home page", () => {
    expect(
      renderToStaticMarkup(<Breadcrumbs slug="home" pageTitle="Home" knownSlugs={[]} />),
    ).toBe("");
  });

  it("skips an ancestor that has no page of its own", () => {
    const html = renderToStaticMarkup(
      <Breadcrumbs slug="services/design" pageTitle="Design" knownSlugs={[]} />,
    );
    expect(html).not.toContain('href="/services"');
    expect(html).toContain('href="/"');
  });
});
