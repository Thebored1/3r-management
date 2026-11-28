"use client";

// Leaf blocks that carry the page's actual content: Icon, Heading,
// Text, Button and Image.

import React, { useState } from "react";
import { useNode, useEditor } from "@craftjs/core";
import { IconView, HeadingView, TextView, ButtonView, ImageView, type IconName } from "../views";
import { type BlockStyle } from "../style";
import { defaultsFor, BLOCK_SCHEMA } from "../manifest";
import { InlineText, RichText } from "@/editor/inline";
import { AltInput, Group, NumberSlider, Segmented, TextInput, ColorControl, StyleControls, MediaControl, Row as FieldRow } from "@/editor/controls";
import { BlockShell, useBlockProps } from "./shell";
import { BLOCK_LIST } from "../craft";

/* ---------------- Icon ---------------- */

interface IconBlockProps {
  style?: BlockStyle;
  name?: IconName;
  size?: number;
  strokeWidth?: number;
  color?: string;
}

export function Icon(props: IconBlockProps) {
  return (
    <BlockShell label="Icon">
      <IconView {...props} />
    </BlockShell>
  );
}

function IconSettings() {
  const { props, set, setStyle } = useBlockProps<IconBlockProps>();
  const names = (BLOCK_SCHEMA.Icon.props.name.options ?? []) as string[];
  return (
    <>
      <Group title="Icon">
        <FieldRow label="Glyph">
          <select
            value={props.name ?? "sparkles"}
            onChange={(e) => set({ name: e.target.value as IconName })}
            className="w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-[13px] outline-none focus:border-indigo-500"
          >
            {names.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </FieldRow>
        <NumberSlider label="Size" value={props.size ?? 22} min={12} max={96} onChange={(v) => set({ size: v })} />
        <NumberSlider label="Stroke" value={props.strokeWidth ?? 1.5} min={0.5} max={3} step={0.1} suffix="" onChange={(v) => set({ strokeWidth: v })} />
        <ColorControl label="Colour" value={props.color ?? ""} onChange={(v) => set({ color: v })} />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Icon.craft = {
  displayName: "Icon",
  props: defaultsFor("Icon"),
  related: { settings: IconSettings },
};


/* ---------------- Heading ---------------- */

interface HeadingBlockProps {
  style?: BlockStyle;
  text?: string;
  level?: 1 | 2 | 3 | 4;
  size?: number;
  weight?: number;
  tracking?: number;
  lineHeight?: number;
  transform?: "none" | "uppercase" | "lowercase" | "capitalize";
  maxWidth?: number;
}

export function Heading(props: HeadingBlockProps) {
  const { set } = useBlockProps<HeadingBlockProps>();
  return (
    <BlockShell label="Heading">
      <HeadingView
        {...props}
        slotText={
          <InlineText
            value={props.text ?? ""}
            placeholder="Heading"
            onChange={(v) => set({ text: v })}
          />
        }
      />
    </BlockShell>
  );
}

function HeadingSettings() {
  const { props, set, setStyle } = useBlockProps<HeadingBlockProps>();
  return (
    <>
      <Group title="Heading">
        <Segmented
          label="Level"
          value={props.level ?? 2}
          onChange={(v) => set({ level: v })}
          options={[
            { label: "H1", value: 1 as const },
            { label: "H2", value: 2 as const },
            { label: "H3", value: 3 as const },
            { label: "H4", value: 4 as const },
          ]}
        />
        <NumberSlider
          label="Font size"
          value={props.size ?? 38}
          min={12}
          max={120}
          onChange={(v) => set({ size: v })}
        />
        <NumberSlider
          label="Weight"
          value={props.weight ?? 600}
          min={300}
          max={900}
          step={100}
          suffix=""
          onChange={(v) => set({ weight: v })}
        />
        <NumberSlider
          label="Letter spacing"
          value={props.tracking ?? -0.02}
          min={-0.1}
          max={0.4}
          step={0.005}
          suffix="em"
          onChange={(v) => set({ tracking: v })}
        />
        <NumberSlider
          label="Line height"
          value={props.lineHeight ?? 1.15}
          min={0.85}
          max={2.2}
          step={0.01}
          suffix=""
          onChange={(v) => set({ lineHeight: v })}
        />
        <Segmented
          label="Casing"
          value={props.transform ?? "none"}
          onChange={(v) => set({ transform: v })}
          options={[
            { label: "Aa", value: "none" as const, title: "As typed" },
            { label: "AA", value: "uppercase" as const, title: "Uppercase" },
            { label: "aa", value: "lowercase" as const, title: "Lowercase" },
          ]}
        />
        <NumberSlider
          label="Max line length"
          value={props.maxWidth ?? 0}
          max={1200}
          step={20}
          onChange={(v) => set({ maxWidth: v })}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Heading.craft = {
  displayName: "Heading",
  props: defaultsFor("Heading"),
  related: { settings: HeadingSettings },
};


/* ---------------- Text (rich) ---------------- */

interface TextBlockProps {
  style?: BlockStyle;
  html?: string;
  size?: number;
  tracking?: number;
  lineHeight?: number;
  transform?: "none" | "uppercase" | "lowercase" | "capitalize";
  weight?: number;
}

export function Text(props: TextBlockProps) {
  const { set } = useBlockProps<TextBlockProps>();
  const { id } = useNode();
  const { actions, query } = useEditor();
  const [slash, setSlash] = useState<string | null>(null);

  const insertAfter = (factory: () => React.ReactElement) => {
    const parent = query.node(id).get().data.parent;
    if (!parent) return;
    const siblings = query.node(parent).get().data.nodes;
    const tree = query.parseReactElement(factory()).toNodeTree();
    actions.addNodeTree(tree, parent, siblings.indexOf(id) + 1);
    set({ html: "<p></p>" });
    setSlash(null);
  };

  return (
    <BlockShell label="Text">
      <div style={{ position: "relative" }}>
        <TextView
          {...props}
          slotContent={
            <RichText
              html={props.html ?? ""}
              onChange={(v) => set({ html: v })}
              onSlashQuery={setSlash}
            />
          }
        />
        {slash !== null && (
          <SlashMenu query={slash} onPick={insertAfter} onClose={() => setSlash(null)} />
        )}
      </div>
    </BlockShell>
  );
}

function SlashMenu({
  query,
  onPick,
  onClose,
}: {
  query: string;
  onPick: (factory: () => React.ReactElement) => void;
  onClose: () => void;
}) {
  const items = BLOCK_LIST.filter((b) =>
    b.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (items.length === 0) return null;
  return (
    <div
      contentEditable={false}
      className="absolute left-0 top-full z-40 mt-1 w-60 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-2xl"
    >
      <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
        Insert block
      </div>
      {items.map((b) => (
        <button
          key={b.name}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(b.make);
          }}
          className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-neutral-700 hover:bg-indigo-50"
        >
          <span className="text-neutral-400">{b.icon}</span>
          {b.name}
        </button>
      ))}
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          onClose();
        }}
        className="mt-1 w-full border-t border-neutral-100 px-3 py-1.5 text-left text-[11px] text-neutral-400 hover:bg-neutral-50"
      >
        Dismiss
      </button>
    </div>
  );
}

function TextSettings() {
  const { props, set, setStyle } = useBlockProps<TextBlockProps>();
  return (
    <>
      <Group title="Text">
        <NumberSlider
          label="Font size"
          value={props.size ?? 17}
          min={11}
          max={40}
          onChange={(v) => set({ size: v })}
        />
        <NumberSlider
          label="Weight"
          value={props.weight ?? 400}
          min={300}
          max={900}
          step={100}
          suffix=""
          onChange={(v) => set({ weight: v })}
        />
        <NumberSlider
          label="Letter spacing"
          value={props.tracking ?? 0}
          min={-0.05}
          max={0.4}
          step={0.005}
          suffix="em"
          onChange={(v) => set({ tracking: v })}
        />
        <NumberSlider
          label="Line height"
          value={props.lineHeight ?? 1.7}
          min={1}
          max={2.4}
          step={0.05}
          suffix=""
          onChange={(v) => set({ lineHeight: v })}
        />
        <Segmented
          label="Casing"
          value={props.transform ?? "none"}
          onChange={(v) => set({ transform: v })}
          options={[
            { label: "Aa", value: "none" as const, title: "As typed" },
            { label: "AA", value: "uppercase" as const, title: "Uppercase" },
            { label: "aa", value: "lowercase" as const, title: "Lowercase" },
          ]}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Text.craft = {
  displayName: "Text",
  props: defaultsFor("Text"),
  related: { settings: TextSettings },
};


/* ---------------- Button ---------------- */

interface ButtonBlockProps {
  style?: BlockStyle;
  label?: string;
  href?: string;
  newTab?: boolean;
  nofollow?: boolean;
  bgColor?: string;
  textColor?: string;
  radius?: number;
  size?: "sm" | "md" | "lg";
  variant?: "solid" | "outline" | "glass" | "link";
  icon?: "none" | "arrow-right" | "arrow-up-right";
  tracking?: number;
  transform?: "none" | "uppercase" | "lowercase" | "capitalize";
}

export function Button(props: ButtonBlockProps) {
  const { set } = useBlockProps<ButtonBlockProps>();
  return (
    <BlockShell label="Button">
      <ButtonView
        {...props}
        slotLabel={
          <InlineText
            value={props.label ?? ""}
            placeholder="Button"
            onChange={(v) => set({ label: v })}
          />
        }
      />
    </BlockShell>
  );
}

function ButtonSettings() {
  const { props, set, setStyle } = useBlockProps<ButtonBlockProps>();
  return (
    <>
      <Group title="Button">
        <TextInput label="Link" value={props.href ?? ""} placeholder="/contact" onChange={(v) => set({ href: v })} />
        <FieldRow label="Link options">
          <label className="flex items-center gap-2 text-[13px] text-neutral-700">
            <input
              type="checkbox"
              checked={!!props.newTab}
              onChange={(e) => set({ newTab: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
            Open in new tab
          </label>
          <label className="flex items-center gap-2 text-[13px] text-neutral-700">
            <input
              type="checkbox"
              checked={!!props.nofollow}
              onChange={(e) => set({ nofollow: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
            Nofollow
          </label>
        </FieldRow>
        <Segmented
          label="Variant"
          value={props.variant ?? "solid"}
          onChange={(v) => set({ variant: v })}
          options={[
            { label: "Solid", value: "solid" as const },
            { label: "Outline", value: "outline" as const },
            { label: "Glass", value: "glass" as const, title: "Translucent blurred fill for use over photos" },
            { label: "Link", value: "link" as const, title: "Plain text link with no background" },
          ]}
        />
        <Segmented
          label="Icon"
          value={props.icon ?? "none"}
          onChange={(v) => set({ icon: v })}
          options={[
            { label: "None", value: "none" as const },
            { label: "→", value: "arrow-right" as const },
            { label: "↗", value: "arrow-up-right" as const },
          ]}
        />
        <Segmented
          label="Size"
          value={props.size ?? "md"}
          onChange={(v) => set({ size: v })}
          options={[
            { label: "S", value: "sm" as const },
            { label: "M", value: "md" as const },
            { label: "L", value: "lg" as const },
          ]}
        />
        <ColorControl label="Button colour" value={props.bgColor ?? ""} onChange={(v) => set({ bgColor: v })} />
        <ColorControl label="Label colour" value={props.textColor ?? ""} onChange={(v) => set({ textColor: v })} />
        <NumberSlider label="Radius" value={props.radius ?? 999} max={999} onChange={(v) => set({ radius: v })} />
        <NumberSlider
          label="Letter spacing"
          value={props.tracking ?? 0}
          min={-0.05}
          max={0.4}
          step={0.005}
          suffix="em"
          onChange={(v) => set({ tracking: v })}
        />
        <Segmented
          label="Casing"
          value={props.transform ?? "none"}
          onChange={(v) => set({ transform: v })}
          options={[
            { label: "Aa", value: "none" as const, title: "As typed" },
            { label: "AA", value: "uppercase" as const, title: "Uppercase" },
            { label: "aa", value: "lowercase" as const, title: "Lowercase" },
          ]}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Button.craft = {
  displayName: "Button",
  props: defaultsFor("Button"),
  related: { settings: ButtonSettings },
};


/* ---------------- Image ---------------- */

interface ImageBlockProps {
  style?: BlockStyle;
  src?: string;
  alt?: string;
  radius?: number;
  height?: number;
  fit?: "cover" | "contain";
  caption?: string;
}

export function ImageBlock(props: ImageBlockProps) {
  return (
    <BlockShell label="Image">
      <ImageView {...props} />
    </BlockShell>
  );
}

function ImageSettings() {
  const { props, set, setStyle } = useBlockProps<ImageBlockProps>();
  return (
    <>
      <Group title="Image">
        <MediaControl
          label="Image"
          value={props.src ?? ""}
          onChange={(v) => set({ src: v })}
          onLibraryAlt={(alt) => {
            if (!(props.alt ?? "").trim()) set({ alt });
          }}
        />
        <AltInput value={props.alt ?? ""} onChange={(v) => set({ alt: v })} />
        <TextInput label="Caption" value={props.caption ?? ""} onChange={(v) => set({ caption: v })} />
        <NumberSlider label="Height" value={props.height ?? 0} max={900} step={10} onChange={(v) => set({ height: v })} />
        <Segmented
          label="Fit"
          value={props.fit ?? "cover"}
          onChange={(v) => set({ fit: v })}
          options={[
            { label: "Cover", value: "cover" as const },
            { label: "Contain", value: "contain" as const },
          ]}
        />
        <NumberSlider label="Radius" value={props.radius ?? 12} max={80} onChange={(v) => set({ radius: v })} />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

ImageBlock.craft = {
  displayName: "Image",
  props: defaultsFor("ImageBlock"),
  related: { settings: ImageSettings },
};

