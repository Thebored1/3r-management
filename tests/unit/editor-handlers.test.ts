import { describe, it, expect } from "vitest";
import { DefaultEventHandlers } from "@craftjs/core";
import { createHandlersFactory, guardCanvasEvent } from "@/editor/handlers";

// The canvas passes Craft a `handlers` factory (src/editor/handlers.ts). Two
// properties keep the editor usable, and each one broke it once:
//  - the same store always gets the same handler, or a production build loses
//    the drag state mid-drag and nothing can be dropped;
//  - a different store gets its own handler, bound to that store, or clicks
//    select nodes in a discarded store and nothing on the canvas can be selected.

type Store = Parameters<ReturnType<typeof createHandlersFactory>>[0];
const fakeStore = () => ({ query: {}, actions: {} }) as unknown as Store;
const storeOf = (h: unknown) => (h as { options: { store: Store } }).options.store;

describe("canvas event handlers factory", () => {
  it("returns one handler per store, however often Craft asks", () => {
    const factory = createHandlersFactory();
    const store = fakeStore();
    const first = factory(store);
    expect(first).toBeInstanceOf(DefaultEventHandlers);
    for (let i = 0; i < 5; i++) expect(factory(store)).toBe(first);
  });

  it("a new store gets a new handler bound to that store, not the first one", () => {
    const factory = createHandlersFactory();
    const [a, b] = [fakeStore(), fakeStore()];
    const ha = factory(a);
    const hb = factory(b);
    expect(hb).not.toBe(ha);
    expect(storeOf(ha)).toBe(a);
    expect(storeOf(hb)).toBe(b);
    expect(factory(a)).toBe(ha);
  });

  // React can replace the store object in the middle of a drag, so dragstart
  // and dragend may reach different handlers. The drop must survive that.
  it("finishes a drag on a different handler than it started on", () => {
    type Drag = { positioner: unknown; dragTarget: unknown; dropElement: (cb: (target: unknown, at: unknown) => void) => void };
    const factory = createHandlersFactory();
    const actions = { setIndicator: () => {}, setNodeEvent: () => {} };
    const store = () => ({ query: {}, actions }) as unknown as Store;
    const [started, ended] = [factory(store()), factory(store())] as unknown as Drag[];
    const indicator = { placement: { index: 1 }, error: null };
    started.dragTarget = { type: "existing", nodes: ["a"] };
    started.positioner = { getIndicator: () => indicator, cleanup: () => {} };
    const drops: unknown[] = [];
    ended.dropElement((target, at) => drops.push([target, at]));
    expect(drops).toEqual([[{ type: "existing", nodes: ["a"] }, indicator]]);
    expect(started.positioner).toBeNull();
  });

  it("keeps two editors' drags apart", () => {
    const [a, b] = [createHandlersFactory()(fakeStore()), createHandlersFactory()(fakeStore())] as unknown as { dragTarget: unknown }[];
    a.dragTarget = { type: "new" };
    expect(b.dragTarget).toBeNull();
  });

  it("keeps Craft's default options", () => {
    const h = createHandlersFactory()(fakeStore()) as unknown as {
      options: { removeHoverOnMouseleave: boolean; isMultiSelectEnabled: (e: MouseEvent) => boolean };
    };
    expect(h.options.removeHoverOnMouseleave).toBe(false);
    expect(h.options.isMultiSelectEnabled({ metaKey: true } as MouseEvent)).toBe(true);
    expect(h.options.isMultiSelectEnabled({ metaKey: false } as MouseEvent)).toBe(false);
  });
});

describe("canvas link and form guard", () => {
  // Stand-ins for DOM nodes: `inLink` says whether closest("a[href]") finds one.
  const node = (inLink: boolean) => ({ closest: (sel: string) => (sel === "a[href]" && inLink ? {} : null) });
  const canvasHolding = (...nodes: unknown[]) => ({ contains: (n: unknown) => nodes.includes(n) });
  const fire = (type: string, target: unknown, canvas: ReturnType<typeof canvasHolding> | null) => {
    const seen = { prevented: false, stopped: false };
    const handled = guardCanvasEvent(
      {
        type,
        target: target as EventTarget,
        preventDefault: () => void (seen.prevented = true),
        stopPropagation: () => void (seen.stopped = true),
      },
      canvas as unknown as Node,
    );
    return { handled, ...seen };
  };

  it("a click on or inside a canvas link is cancelled before anything else sees it", () => {
    const link = node(true);
    expect(fire("click", link, canvasHolding(link))).toEqual({ handled: true, prevented: true, stopped: true });
  });

  it("other canvas clicks (blocks, the block toolbar, text) are left alone", () => {
    const block = node(false);
    const text = {}; // a text node has no closest()
    expect(fire("click", block, canvasHolding(block))).toEqual({ handled: false, prevented: false, stopped: false });
    expect(fire("click", text, canvasHolding(text)).handled).toBe(false);
  });

  it("links and forms outside the canvas work as normal", () => {
    const link = node(true);
    expect(fire("click", link, canvasHolding()).handled).toBe(false);
    expect(fire("submit", link, canvasHolding()).handled).toBe(false);
    expect(fire("click", link, null).handled).toBe(false);
  });

  it("a form inside the canvas never submits", () => {
    const form = node(false);
    expect(fire("submit", form, canvasHolding(form))).toEqual({ handled: true, prevented: true, stopped: true });
  });
});
