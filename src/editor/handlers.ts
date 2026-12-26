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
// handler across any number of useMemo recomputations. Options mirror Craft's
// default factory (see @craftjs/core store.tsx).
//
// The cache is per store, not one instance for the component's lifetime.
// <Editor> can create its store more than once (it does on the first mount),
// and a handler built for a discarded store selects, hovers and drops nodes
// in a store nothing renders from: every click on the canvas did nothing.
//
// That store object is memoised too, so React can also replace it mid-drag:
// `dragstart` then reaches one instance and `dragend` another, and the drop is
// lost. It showed up whenever the pointer kept moving before release, as a
// hand does, and never with a still pointer. So the drag in progress is held
// here, shared by every instance this editor creates. There is only ever one.
type DragState = { positioner: unknown; dragTarget: unknown; draggedElementShadow: unknown };

export function createHandlersFactory(): HandlersFactory {
  const instances = new WeakMap<Store, ReturnType<HandlersFactory>>();
  const drag: DragState = { positioner: null, dragTarget: null, draggedElementShadow: null };
  return (store) => {
    let instance = instances.get(store);
    if (!instance) {
      instance = new DefaultEventHandlers({
        store,
        removeHoverOnMouseleave: false,
        isMultiSelectEnabled: (e: MouseEvent) => !!e.metaKey,
      });
      for (const key of Object.keys(drag) as (keyof DragState)[]) {
        Object.defineProperty(instance, key, {
          configurable: true,
          enumerable: true,
          get: () => drag[key],
          set: (value: unknown) => {
            drag[key] = value;
          },
        });
      }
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
