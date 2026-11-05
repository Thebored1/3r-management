import { describe, it, expect } from "vitest";
import { compile, compileExisting, decompile, validate } from "@/lib/doc";

/**
 * The guard rails the README promises to agents.
 *
 * `GET /api/blocks` tells an agent what it may send, and the compiler is what
 * holds it to that: unknown types rejected with the valid list, numbers
 * clamped, bad enums defaulted, unknown props dropped. An agent cannot be
 * trusted to read the docs, so these are the load-bearing checks - if they
 * regress, malformed input reaches the renderer instead of a useful error.
 */
describe("compile", () => {
  it("wraps a bare list of blocks in a Section", () => {
    // The root must always be a canvas, or nothing can be dropped into it.
    const { nodes, errors } = compile([{ type: "Heading", props: { text: "Hi" } }]);
    expect(errors).toEqual([]);
    expect(nodes.ROOT).toBeDefined();
    expect(nodes.ROOT!.type.resolvedName).toBe("Section");
  });

  it("wraps a non-canvas root and says so", () => {
    const { nodes, warnings } = compile({ type: "Heading", props: { text: "Hi" } });
    expect(nodes.ROOT!.type.resolvedName).toBe("Section");
    expect(warnings.join(" ")).toMatch(/cannot hold children/i);
  });

  it("links children to their parent", () => {
    const { nodes } = compile([{ type: "Heading" }, { type: "Text" }]);
    const childIds = nodes.ROOT!.nodes;
    expect(childIds).toHaveLength(2);
    for (const id of childIds) {
      expect(nodes[id]!.parent).toBe("ROOT");
    }
  });

  describe("rejects what it cannot render", () => {
    it("names the unknown type", () => {
      const { errors } = compile([{ type: "Carousel" }]);
      expect(errors.join(" ")).toContain("Carousel");
    });

    it("lists the valid types so an agent can self-correct", () => {
      // The whole point: an error an agent can act on without asking a human.
      const { errors } = compile([{ type: "Carousel" }]);
      expect(errors.join(" ")).toContain("Heading");
      expect(errors.join(" ")).toContain("Section");
    });

    it("does not offer internal blocks as options", () => {
      // ColumnDrop is created by the compiler; suggesting it would send an
      // agent down a path that then errors.
      const { errors } = compile([{ type: "Carousel" }]);
      expect(errors.join(" ")).not.toContain("ColumnDrop");
    });

    it("refuses an internal block authored directly", () => {
      const { errors } = compile([{ type: "ColumnDrop" }]);
      expect(errors.join(" ")).toMatch(/structural|cannot be authored/i);
    });

    it("rejects input that is not a document at all", () => {
      expect(compile(null as never).errors.length).toBeGreaterThan(0);
      expect(compile({} as never).errors.length).toBeGreaterThan(0);
    });
  });

  describe("coerces props instead of trusting them", () => {
    const props = (p: Record<string, unknown>) => {
      const { nodes } = compile([{ type: "Heading", props: p }]);
      const id = nodes.ROOT!.nodes[0]!;
      return nodes[id]!.props as Record<string, unknown>;
    };

    it("clamps a number above the maximum", () => {
      expect(props({ size: 9999 }).size).toBe(120);
    });

    it("clamps a number below the minimum", () => {
      expect(props({ size: -50 }).size).toBe(12);
    });

    it("keeps a number inside the range", () => {
      expect(props({ size: 48 }).size).toBe(48);
    });

    it("handles negative ranges correctly", () => {
      // tracking runs from -0.1 to 0.4; a naive Math.max would break this.
      expect(props({ tracking: -5 }).tracking).toBe(-0.1);
      expect(props({ tracking: -0.05 }).tracking).toBe(-0.05);
    });

    it("falls back to the default when a number is not a number", () => {
      expect(props({ size: "enormous" }).size).toBe(38);
    });

    it("warns rather than failing silently on a bad number", () => {
      const { warnings } = compile([{ type: "Heading", props: { size: "enormous" } }]);
      expect(warnings.join(" ")).toMatch(/size/);
    });

    it("falls back to the default for an invalid enum", () => {
      expect(props({ transform: "sideways" }).transform).toBe("none");
    });

    it("accepts a valid enum", () => {
      expect(props({ transform: "uppercase" }).transform).toBe("uppercase");
    });

    it("matches enum options that are numbers", () => {
      // level's options are numeric; a string "3" from JSON must still match.
      expect(props({ level: "3" }).level).toBe(3);
    });

    it("drops unknown props and says which", () => {
      const out = props({ nonsense: "x" });
      expect(out.nonsense).toBeUndefined();
      const { warnings } = compile([{ type: "Heading", props: { nonsense: "x" } }]);
      expect(warnings.join(" ")).toContain("nonsense");
    });

    it("applies defaults for props that were not sent", () => {
      expect(props({}).size).toBe(38);
      expect(props({}).level).toBe(2);
    });

    it("sanitises rich text on the way in", () => {
      const { nodes } = compile([
        { type: "Text", props: { html: `<p onclick="alert(1)">hi</p><script>alert(2)</script>` } },
      ]);
      const stored = JSON.stringify(nodes);
      expect(stored).not.toMatch(/<\s*script/i);
      expect(stored).not.toMatch(/onclick/i);
      expect(stored).toContain("hi");
    });
  });

  describe("list item fields", () => {
    const formFields = (fields: unknown[]) => {
      const { nodes } = compile([{ type: "Form", props: { fields } }]);
      const id = nodes.ROOT!.nodes[0]!;
      return (nodes[id]!.props as { fields: Record<string, unknown>[] }).fields;
    };

    it("keeps a real boolean list field", () => {
      const out = formFields([
        { label: "A", name: "a", type: "text", required: true },
        { label: "B", name: "b", type: "text", required: false },
      ]);
      expect(out[0]!.required).toBe(true);
      expect(out[1]!.required).toBe(false);
    });

    it("reads a legacy yes/no string leniently", () => {
      // Trees saved before `required` became a checkbox stored "yes"/"no".
      const out = formFields([
        { label: "A", name: "a", type: "text", required: "no" },
        { label: "B", name: "b", type: "text", required: "yes" },
      ]);
      expect(out[0]!.required).toBe(false);
      expect(out[1]!.required).toBe(true);
    });
  });

  describe("columns", () => {
    it("generates a drop zone per column", () => {
      const { nodes, errors } = compile([
        {
          type: "Columns",
          props: { count: 2 },
          slots: {
            "col-0": [{ type: "Heading", props: { text: "Left" } }],
            "col-1": [{ type: "Text" }],
          },
        },
      ]);
      expect(errors).toEqual([]);
      const drops = Object.values(nodes).filter((n) => n.type.resolvedName === "ColumnDrop");
      expect(drops).toHaveLength(2);
    });
  });
});

describe("validate", () => {
  it("passes a well-formed document", () => {
    const result = validate([{ type: "Heading", props: { text: "Hi" } }]);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("fails an unknown block", () => {
    expect(validate([{ type: "Nope" }]).ok).toBe(false);
  });

  it("passes with warnings, because a warning is not a failure", () => {
    const result = validate([{ type: "Heading", props: { nonsense: "x" } }]);
    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it("clamps silently — out of range is not worth a warning", () => {
    // Pinning current behaviour rather than asserting a preference: a value
    // outside the range still has an obvious correct answer, so it is applied
    // without comment. Only input with no sensible reading (a non-number, an
    // unknown enum, an unknown prop) is reported back.
    const result = validate([{ type: "Heading", props: { size: 9999 } }]);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([]);
  });
});

describe("decompile", () => {
  it("round-trips a document back to its authored shape", () => {
    const doc = [
      { type: "Heading", props: { text: "Title", level: 2 } },
      { type: "Text", props: { html: "<p>Body</p>" } },
    ];
    const back = decompile(compile(doc).nodes);
    expect(back).not.toBeNull();
    expect(back!.type).toBe("Section");
    const kids = back!.children ?? [];
    expect(kids.map((c) => c.type)).toEqual(["Heading", "Text"]);
    expect((kids[0]!.props as Record<string, unknown>).text).toBe("Title");
  });

  it("returns null for an empty tree rather than throwing", () => {
    expect(decompile({})).toBeNull();
  });
});

/**
 * Compiled nodes are the second way into the `layout` field: the canvas
 * writes them, and so can any API client. That path used to skip every guard
 * rail except the rich-text scrub, which meant the checks the authored tree
 * gets could be avoided simply by sending a different shape.
 *
 * The structural ones are the point. A node listing an ancestor among its
 * children is not a bad value in a field — it is unbounded recursion in the
 * server renderer, on every request for that page, until the process gives up.
 */
describe("compileExisting", () => {
  const node = (over: Record<string, unknown> = {}) => ({
    type: { resolvedName: "Section" },
    isCanvas: true,
    props: {},
    displayName: "Section",
    custom: {},
    hidden: false,
    nodes: [],
    linkedNodes: {},
    ...over,
  });

  it("accepts a well-formed graph", () => {
    const { nodes, errors } = compileExisting({
      ROOT: node({ nodes: ["a"] }),
      a: node({ type: { resolvedName: "Heading" }, isCanvas: false, parent: "ROOT" }),
    });
    expect(errors).toEqual([]);
    expect(Object.keys(nodes).sort()).toEqual(["ROOT", "a"]);
  });

  it("refuses a cycle rather than letting the renderer recurse for ever", () => {
    const { errors } = compileExisting({
      ROOT: node({ nodes: ["a"] }),
      a: node({ nodes: ["ROOT"], parent: "ROOT" }),
    });
    expect(errors.join(" ")).toMatch(/cycle|more than once/i);
  });

  it("refuses a node that is its own child", () => {
    const { errors } = compileExisting({ ROOT: node({ nodes: ["ROOT"] }) });
    expect(errors.length).toBeGreaterThan(0);
  });

  it("refuses a child id that does not exist", () => {
    const { errors } = compileExisting({ ROOT: node({ nodes: ["ghost"] }) });
    expect(errors.join(" ")).toMatch(/does not exist/i);
  });

  it("refuses an unknown block type, with the list of valid ones", () => {
    const { errors } = compileExisting({ ROOT: node({ type: { resolvedName: "Fake" } }) });
    expect(errors.join(" ")).toMatch(/Unknown block type "Fake"/);
    expect(errors.join(" ")).toMatch(/Known types:/);
  });

  it("refuses a graph with no ROOT", () => {
    const { errors } = compileExisting({ a: node() });
    expect(errors.join(" ")).toMatch(/ROOT/);
  });

  it("clamps numbers the same way the authored path does", () => {
    const { nodes } = compileExisting({
      ROOT: node({ nodes: ["a"] }),
      a: node({
        type: { resolvedName: "Heading" },
        isCanvas: false,
        parent: "ROOT",
        props: { text: "x", level: 99 },
      }),
    });
    expect(Number(nodes.a.props.level)).toBeLessThanOrEqual(6);
  });

  it("sanitises rich text on this path too", () => {
    const { nodes } = compileExisting({
      ROOT: node({ nodes: ["a"] }),
      a: node({
        type: { resolvedName: "Text" },
        isCanvas: false,
        parent: "ROOT",
        props: { html: `<p onclick="alert(1)">hi</p><script>alert(2)</script>` },
      }),
    });
    const html = String(nodes.a.props.html);
    expect(html).not.toMatch(/<\s*script/i);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
  });

  it("drops nodes nothing points at", () => {
    // Otherwise a document grows without bound across repeated writes.
    const { nodes, warnings } = compileExisting({ ROOT: node(), orphan: node() });
    expect(Object.keys(nodes)).toEqual(["ROOT"]);
    expect(warnings.join(" ")).toMatch(/not reachable/i);
  });
});

describe("url prop kind (link hrefs)", () => {
  // A Button renders a server-side <a href>, and its href comes from an agent,
  // which is untrusted. Before this the href was a plain string and skipped the
  // scheme allowlist rich-text hrefs go through — a javascript: URL reached the
  // anchor unchanged. The `url` kind closes that; these pin it.
  const href = (value: unknown) => {
    const { nodes } = compile([{ type: "Button", props: { href: value } }]);
    const id = nodes.ROOT!.nodes[0]!;
    return (nodes[id]!.props as { href: string }).href;
  };

  it("drops a javascript: href back to the default", () => {
    expect(href("javascript:alert(1)")).toBe("#");
    // The classic entity/case bypasses isSafeUrl already handles.
    expect(href("JavaScript:alert(1)")).toBe("#");
    expect(href("data:text/html,<script>alert(1)</script>")).toBe("#");
  });

  it("keeps a relative path and a safe absolute URL", () => {
    expect(href("/services")).toBe("/services");
    expect(href("https://example.com/x")).toBe("https://example.com/x");
    expect(href("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(href("#section")).toBe("#section");
  });

  it("sanitises a url field inside a list item (Links block)", () => {
    const linkHref = (value: unknown) => {
      const { nodes } = compile([
        { type: "Links", props: { items: [{ label: "x", href: value, description: "" }] } },
      ]);
      const id = nodes.ROOT!.nodes[0]!;
      return (nodes[id]!.props as { items: { href: string }[] }).items[0]!.href;
    };
    expect(linkHref("javascript:alert(1)")).toBe("/"); // the Links href field default
    expect(linkHref("/about")).toBe("/about");
    expect(linkHref("https://example.com")).toBe("https://example.com");
  });
});
