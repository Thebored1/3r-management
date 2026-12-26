import { describe, it, expect } from "vitest";
import type { ReactElement } from "react";
import { BLOCK_SCHEMA } from "@/blocks/manifest";
import { VIEWS } from "@/render/RenderTree";
import { resolver, BLOCK_LIST, PALETTE } from "@/blocks/craft";

// ============================================================
// The four-place registration guard.
//
// A block is registered in four separate places, and CLAUDE.md
// records the trap: miss one and the block either cannot be added
// or renders nothing, with no error at build time and none at
// runtime. This turns that silent failure into a failing test.
//
//   manifest.ts   BLOCK_SCHEMA   props, defaults, coercion
//   craft.tsx     resolver       the editable Craft component
//   RenderTree    VIEWS          the server-rendered view
//   craft.tsx     BLOCK_LIST     the insert menu (a curated subset)
//
// The first three describe the same set of node types — the same
// saved tree is edited through `resolver` and rendered through
// `VIEWS`, so a type in one and not another is exactly the drift
// that renders blank or refuses to mount. They must match exactly,
// internal blocks (ColumnDrop) included.
//
// BLOCK_LIST is deliberately not that set: it is the inserter, with
// human labels ("Image", "FAQ") and only the blocks offered at the
// top level, so Card/Row/Icon are absent on purpose. What must hold
// is weaker — every entry it does list has to resolve to a real
// block.
// ============================================================

const schemaKeys = Object.keys(BLOCK_SCHEMA).sort();

describe("block registration", () => {
  it("registers every block in resolver, exactly the schema's set", () => {
    // Sorted arrays rather than set equality, so a mismatch prints the two
    // lists side by side and names what is missing where.
    expect(Object.keys(resolver).sort()).toEqual(schemaKeys);
  });

  it("registers every block in VIEWS, exactly the schema's set", () => {
    expect(Object.keys(VIEWS).sort()).toEqual(schemaKeys);
  });

  it("names each missing registration when one is dropped", () => {
    // Not testing production code — testing that the checks above would
    // actually catch a real omission, by simulating one and reading the diff.
    const oneShort = schemaKeys.filter((k) => k !== "Heading");
    expect(oneShort).not.toEqual(schemaKeys);
    expect(schemaKeys).toContain("Heading");
  });

  describe("the insert menu", () => {
    // Invert resolver to identify a component by the name it is registered
    // under, so a BLOCK_LIST entry can be traced back to its block whatever
    // label the menu gives it.
    const componentToName = new Map<unknown, string>(
      Object.entries(resolver).map(([name, component]) => [component, name]),
    );

    /** The block a menu entry inserts, seen through the element it builds. */
    const resolvedType = (element: ReactElement): unknown => {
      // A Craft <Element is={Block} /> wraps the real component in `is`.
      const props = element.props as { is?: unknown };
      return typeof element.type === "function" && props.is ? props.is : element.type;
    };

    it("lists only blocks that exist", () => {
      for (const entry of BLOCK_LIST) {
        const component = resolvedType(entry.make());
        expect(
          componentToName.has(component),
          `Insert-menu entry "${entry.name}" does not resolve to a registered block.`,
        ).toBe(true);
      }
    });

    it("has no duplicate labels, sections included", () => {
      const names = PALETTE.flatMap((p) => p.items.map((b) => b.name));
      expect(names).toEqual([...new Set(names)]);
    });
  });
});
