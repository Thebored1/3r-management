import type { ComponentProps } from "react";
import { DefaultEventHandlers, type Editor } from "@craftjs/core";

type HandlersFactory = NonNullable<ComponentProps<typeof Editor>["handlers"]>;
type Store = Parameters<HandlersFactory>[0];

// Craft.js stores each drag's state (Positioner, dragTarget) on a
// DefaultEventHandlers instance that its <Events> creates inside a
// `useMemo(() => …handlers(store), [store])`. React is free to discard a
// useMemo value and recompute it even when deps are unchanged — and under a
// React 19 *production* build it does exactly that mid-drag, so `dragstart`
// runs on one handler instance and `dragend` on a fresh one whose
// `positioner` is null. Craft's drop then early-returns: the block never
// lands and the drag state is left stuck. It only reproduces in a production
// build, so `next dev` looks fine while the built admin cannot drop anything.
//
// Passing our own `handlers` factory that caches the instance keeps a single
// handler across any number of useMemo recomputations, so the whole drag —
// and the drop — runs against one Positioner. Options mirror Craft's default
// factory (see @craftjs/core store.tsx).
//
// The cache is per store, not one instance for the component's lifetime.
// <Editor> can create its store more than once (it does on the first mount),
// and a handler built for a discarded store selects, hovers and drops nodes
// in a store nothing renders from: every click on the canvas did nothing.
export function createHandlersFactory(): HandlersFactory {
  const instances = new WeakMap<Store, ReturnType<HandlersFactory>>();
  return (store) => {
    let instance = instances.get(store);
    if (!instance) {
      instance = new DefaultEventHandlers({
        store,
        removeHoverOnMouseleave: false,
        isMultiSelectEnabled: (e: MouseEvent) => !!e.metaKey,
      });
      instances.set(store, instance);
    }
    return instance;
  };
}

// The canvas renders blocks exactly as published, so buttons, cards and nav
// items are real links and forms are real forms. Clicking one to select it
// must not follow it: the editor would navigate away (or, with unsaved
// changes, throw up Payload's leave-without-saving dialog), and a form would
// submit for real. Craft selects on mousedown, so cancelling the click and the
// submit leaves selection and inline editing untouched. Only link clicks and
// submits inside `canvas` are touched; the block toolbar's buttons and
// everything outside the canvas work as normal.
export function guardCanvasEvent(
  event: Pick<Event, "type" | "target" | "preventDefault" | "stopPropagation">,
  canvas: Pick<Node, "contains"> | null,
): boolean {
  const target = event.target as (Node & Partial<Pick<Element, "closest">>) | null;
  if (!canvas || !target || !canvas.contains(target)) return false;
  // Text nodes have no closest(); a click on one is not a click on a link.
  if (event.type === "click" && !target.closest?.("a[href]")) return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}
