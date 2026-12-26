"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useField } from "@payloadcms/ui";
import { Editor, Frame, useEditor } from "@craftjs/core";
import { Undo2, Redo2, Plus, Layers as LayersIcon } from "lucide-react";
import { resolver, newPage } from "@/blocks/craft";
import { Inserter, LayerTree, Inspector, PanelTab } from "@/editor/panels";
import { createHandlersFactory, guardCanvasEvent } from "@/editor/handlers";
import "./canvas.css";

// ============================================================
// The block canvas, mounted as the admin UI for the Pages
// `layout` JSON field.
//
// It writes into Payload's form state via useField, so Payload's
// own Save/Publish, drafts, versions and document locking all
// apply — this component owns no persistence of its own.
//
// Autosave is off on the Pages collection precisely because this
// writes on every keystroke; with autosave on, each character
// would become a network write and a version entry.
// ============================================================

type Nodes = Record<string, unknown>;

export function LayoutCanvas({ path }: { path?: string }) {
  const { value, setValue, formInitializing } = useField<Nodes | undefined>({ path });

  // Read through a ref so nothing below depends on its identity, which changes
  // as the form does. See `editor` for why that matters.
  const save = useRef(setValue);
  useEffect(() => {
    save.current = setValue;
  });

  // Craft owns the tree once mounted, so initial data is captured
  // exactly once. Two things matter here:
  //
  //  - Wait for form state to finish loading. Mounting early would
  //    capture an empty value, render the blank starter page, and
  //    then push that over a real layout — silent data loss.
  //  - Never re-feed `value` afterwards; that would reset the
  //    editor mid-edit and fight the user's caret.
  // Held in state, not a ref: a ref read during render is exactly the trap
  // this guards against, and the capture has to survive re-renders untouched.
  // Wrapped in an object so "captured, and it was empty" stays distinct from
  // "not captured yet".
  const [captured, setCaptured] = useState<{ json: string | undefined } | null>(null);

  if (captured === null && !formInitializing) {
    // Set during render, not in an effect: React re-renders immediately
    // without committing, so the blank starter page is never painted.
    setCaptured({
      json: value && Object.keys(value).length ? JSON.stringify(value) : undefined,
    });
  }

  // Debounced so a burst of typing becomes one form-state write.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // The most recent serialize, held so a pending write can still be completed
  // rather than thrown away. `edited` is false while the tree only reflects
  // Craft loading the page (see `push`).
  const pending = useRef<{ json: string; edited: boolean } | null>(null);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const write = pending.current;
    pending.current = null;
    if (write === null) return;
    try {
      // A write that is only the page loading keeps the form unmodified.
      save.current(JSON.parse(write.json) as Nodes, !write.edited);
    } catch {
      /* a malformed serialize is not worth destroying form state over */
    }
  }, []);

  // Craft reports a change when it first loads the page, not only on edits.
  // Written as an edit, that marked every page modified the moment it opened:
  // Save lit up, and leaving an untouched page asked about unsaved changes.
  // Loading runs under history.ignore, while every edit is recorded, so
  // "something to undo" is what separates an edit from the load.
  const push = useCallback(
    (json: string, edited: boolean) => {
      pending.current = { json, edited: edited || !!pending.current?.edited };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 400);
    },
    [flush],
  );

  // Unmounting used to cancel the pending write outright, so anything typed in
  // the last 400ms was silently dropped. Flush instead of discard.
  useEffect(() => () => flush(), [flush]);

  // Unmount alone does not cover the case that actually bites: typing and then
  // clicking Save while the canvas is still mounted. Payload reads form state
  // at submit, so the pending write has to land before that.
  //
  // Both listeners are on the capture phase, which is what makes this work —
  // they run before the submit handler and before whatever the click turns
  // into. `pointerdown` catches the moment the user leaves the canvas for the
  // toolbar; `submit` catches a keyboard save that never involved a pointer.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) flush();
    };
    document.addEventListener("submit", flush, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("submit", flush, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [flush]);

  // One Craft event handler per editor store; see ./handlers.ts.
  const handlers = useMemo(() => createHandlersFactory(), []);

  // Saving into the form re-renders this component, and re-rendering <Editor>
  // makes Craft build a new store. Every block then reattaches to it, which Craft
  // reports as a change, which saves again: a production build span like that for
  // as long as a page was open, using a whole processor core and losing drags
  // whose store vanished halfway. Holding one element means a save never reaches
  // <Editor> at all.
  const editor = useMemo(
    () =>
      captured && (
        <Editor resolver={resolver} handlers={handlers} onNodesChange={(query) => push(query.serialize(), query.history.canUndo())}>
          <CanvasBody initial={captured.json} />
        </Editor>
      ),
    [captured, handlers, push],
  );

  if (captured === null) {
    return (
      <div className="nb-canvas-root" style={{ display: "grid", placeItems: "center" }}>
        <span style={{ fontSize: 13, opacity: 0.5 }}>Loading canvas…</span>
      </div>
    );
  }

  return (
    <div className="nb-canvas-root" ref={rootRef}>
      {editor}
    </div>
  );
}

/** Media queries follow the window, not the canvas, so a desktop layout would be
 *  squeezed into the space between the panels. Lay it out at a desktop width and
 *  scale the result down instead. */
const DESIGN_WIDTH = 1300;

function useFit(ref: React.RefObject<HTMLElement | null>): number {
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(([entry]) => {
      const desktop = window.matchMedia("(min-width: 1025px)").matches;
      setZoom(desktop ? Math.min(1, Math.round((entry.contentRect.width / DESIGN_WIDTH) * 100) / 100) : 1);
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [ref]);
  return zoom;
}

function CanvasBody({ initial }: { initial?: string }) {
  const { actions, canUndo, canRedo } = useEditor((_, q) => ({
    canUndo: q.history.canUndo(),
    canRedo: q.history.canRedo(),
  }));
  const [tab, setTab] = useState<"insert" | "layers">("insert");

  // Links and forms in the canvas must not navigate or submit; see
  // guardCanvasEvent in ./handlers.ts. On window, in the capture phase, because
  // Payload's leave-without-saving guard listens on document (capture) and
  // would otherwise see a canvas link click first.
  const canvasRef = useRef<HTMLElement | null>(null);
  const zoom = useFit(canvasRef);
  useEffect(() => {
    const guard = (event: Event) => guardCanvasEvent(event, canvasRef.current);
    window.addEventListener("click", guard, true);
    window.addEventListener("submit", guard, true);
    return () => {
      window.removeEventListener("click", guard, true);
      window.removeEventListener("submit", guard, true);
    };
  }, []);

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-black/10 bg-white px-2">
        <button
          type="button"
          title="Undo"
          disabled={!canUndo}
          onClick={() => actions.history.undo()}
          className="flex h-7 w-7 items-center justify-center rounded text-neutral-600 hover:bg-neutral-100 disabled:opacity-30"
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          title="Redo"
          disabled={!canRedo}
          onClick={() => actions.history.redo()}
          className="flex h-7 w-7 items-center justify-center rounded text-neutral-600 hover:bg-neutral-100 disabled:opacity-30"
        >
          <Redo2 size={15} />
        </button>
        <span className="ml-2 text-[12px] text-neutral-500">
          Changes save with the document — use Payload&apos;s Save button.
        </span>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-56 shrink-0 flex-col border-r border-black/10 bg-white">
          <div className="flex border-b border-black/10">
            <PanelTab active={tab === "insert"} onClick={() => setTab("insert")} icon={<Plus size={13} />}>
              Blocks
            </PanelTab>
            <PanelTab active={tab === "layers"} onClick={() => setTab("layers")} icon={<LayersIcon size={13} />}>
              Layers
            </PanelTab>
          </div>
          <div className="nb-scroll min-h-0 flex-1 overflow-y-auto">
            {tab === "insert" ? <Inserter /> : <LayerTree />}
          </div>
        </aside>

        <main
          ref={canvasRef}
          className="nb-scroll min-h-0 flex-1 overflow-y-auto bg-neutral-100 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) actions.selectNode();
          }}
        >
          <div className="r3-site elementor-default elementor-kit-6 mx-auto bg-white shadow-sm ring-1 ring-black/5" style={{ zoom }}>
            <Frame data={initial}>
              {newPage()}
            </Frame>
          </div>
        </main>

        <aside className="nb-scroll w-64 shrink-0 overflow-y-auto border-l border-black/10 bg-white">
          <Inspector />
        </aside>
      </div>
    </>
  );
}
