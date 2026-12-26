"use client";

// Shared editor infrastructure: selection chrome, the drag/duplicate
// toolbar, and the hook a block uses to read and patch its own props.
// No block depends on another through this file — only the reverse.

import React from "react";
import { useNode, useEditor, type Node, type NodeTree } from "@craftjs/core";
import { GripVertical, Copy, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import { defaultStyle, type BlockStyle } from "../style";

const randomId = () => Math.random().toString(36).slice(2, 9);

/** Deep-clone a node subtree with fresh ids — the canonical Craft.js duplicate. */
function useDuplicate() {
  const { query, actions } = useEditor();
  return (id: string) => {
    const tree = query.node(id).toNodeTree();
    const nodes: Record<string, Node> = {};

    const clone = (nodeId: string, newParent?: string): string => {
      const node = tree.nodes[nodeId];
      const newId = randomId();
      const childIds = node.data.nodes.map((c: string) => clone(c, newId));
      const linked = Object.entries(node.data.linkedNodes ?? {}).reduce<Record<string, string>>(
        (acc, [key, childId]) => {
          acc[key] = clone(childId as string, newId);
          return acc;
        },
        {},
      );
      const draft = {
        ...node,
        id: newId,
        data: {
          ...node.data,
          nodes: childIds,
          linkedNodes: linked,
          parent: newParent ?? node.data.parent,
        },
      } as Node;
      nodes[newId] = query.parseFreshNode(draft).toNode();
      return newId;
    };

    const rootNodeId = clone(tree.rootNodeId);
    const parent = query.node(id).get().data.parent;
    if (!parent) return;
    const siblings = query.node(parent).get().data.nodes;
    actions.addNodeTree({ rootNodeId, nodes } as NodeTree, parent, siblings.indexOf(id) + 1);
  };
}

/* ---------------- selection chrome ---------------- */

/** Drag handle, move, duplicate and delete for the selected block. */
export function BlockToolbar({ label, className, style }: { label: string; className: string; style?: React.CSSProperties }) {
  const { connectors: { drag }, id } = useNode();
  const { actions, query } = useEditor();
  const duplicate = useDuplicate();

  const parent = query.node(id).get()?.data?.parent;
  const siblings = parent ? query.node(parent).get().data.nodes : [];
  const index = siblings.indexOf(id);

  const moveTo = (target: number) => {
    if (!parent || target < 0 || target >= siblings.length) return;
    // Craft removes the node before re-inserting, so moving down needs +1.
    actions.move(id, parent, target > index ? target + 1 : target);
  };

  return (
    <div
      contentEditable={false}
      className={`nb-toolbar ${className} flex items-center gap-0.5 rounded-lg bg-neutral-900 px-1 py-1 text-white shadow-lg`}
      style={style}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <span
        ref={(r) => {
          if (r) drag(r);
        }}
        title="Drag to move"
        className="flex h-6 cursor-grab items-center gap-1 rounded px-1.5 text-[11px] font-medium text-white/80 hover:bg-white/15 active:cursor-grabbing"
      >
        <GripVertical size={12} />
        {label}
      </span>
      <span className="mx-0.5 h-4 w-px bg-white/20" />
      <ChromeBtn title="Move up" onClick={() => moveTo(index - 1)}>
        <ChevronUp size={13} />
      </ChromeBtn>
      <ChromeBtn title="Move down" onClick={() => moveTo(index + 1)}>
        <ChevronDown size={13} />
      </ChromeBtn>
      <ChromeBtn title="Duplicate" onClick={() => duplicate(id)}>
        <Copy size={12} />
      </ChromeBtn>
      <ChromeBtn title="Delete" onClick={() => actions.delete(id)}>
        <Trash2 size={12} />
      </ChromeBtn>
    </div>
  );
}

export function BlockShell({
  children,
  label,
  as = "div",
}: {
  children: React.ReactNode;
  label: string;
  as?: "div" | "section";
}) {
  const {
    connectors: { connect },
    id,
    selected,
    hovered,
  } = useNode((node) => ({
    selected: node.events.selected,
    hovered: node.events.hovered,
  }));
  const { isRoot } = useEditor((_, q) => ({
    isRoot: q.node(id).get()?.data?.parent === null,
  }));
  const Tag = as;

  return (
    <Tag
      ref={(r: HTMLDivElement | null) => {
        if (r) connect(r);
      }}
      style={{
        position: "relative",
        outline: selected
          ? "2px solid #4f46e5"
          : hovered
            ? "1px solid rgb(79 70 229 / 0.4)"
            : "none",
        outlineOffset: -1,
      }}
    >
      {selected && !isRoot && <BlockToolbar label={label} className="absolute -top-9 left-0 z-30" />}
      {children}
    </Tag>
  );
}

function ChromeBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded text-white/70 hover:bg-white/15 hover:text-white"
    >
      {children}
    </button>
  );
}

/** Convenience hook for a block's own props. */
export function useBlockProps<T>() {
  const {
    actions: { setProp },
    props,
  } = useNode((node) => ({ props: node.data.props as T }));
  const set = (patch: Partial<T>) =>
    setProp((p: Record<string, unknown>) => Object.assign(p, patch));
  const setStyle = (patch: Partial<BlockStyle>) =>
    setProp((p: { style?: BlockStyle }) => {
      p.style = { ...defaultStyle, ...(p.style ?? {}), ...patch };
    });
  return { props, set, setStyle };
}
