"use client";

// Blocks that hold other blocks: Section, Row, Card, Columns, and the
// structural ColumnDrop that Columns fills its tracks with.

import React from "react";
import { useNode, Element } from "@craftjs/core";
import { SectionView, CardView, RowView, ColumnsView } from "../views";
import { type BlockStyle } from "../style";
import { defaultsFor } from "../manifest";
import { Group, NumberSlider, Segmented, ColorControl, StyleControls, MediaControl, Row as FieldRow } from "@/editor/controls";
import { BlockShell, useBlockProps } from "./shell";

/* ---------------- Section (canvas container) ---------------- */

interface SectionBlockProps {
  style?: BlockStyle;
  minHeight?: number;
  heightVh?: number;
  valign?: "top" | "center" | "bottom" | "between";
  bgImage?: string;
  overlay?: number;
  scrim?: "none" | "bottom" | "left" | "both";
  scrimStrength?: number;
  children?: React.ReactNode;
}

export function Section({ children, ...props }: SectionBlockProps) {
  const {
    connectors: { connect },
  } = useNode();
  return (
    <div ref={(r) => { if (r) connect(r); }}>
      <SectionView {...props}>
        {children ?? <div className="nb-empty-slot" />}
      </SectionView>
    </div>
  );
}

function SectionSettings() {
  const { props, set, setStyle } = useBlockProps<SectionBlockProps>();
  return (
    <>
      <Group title="Size & position">
        <NumberSlider
          label="Full-screen height"
          value={props.heightVh ?? 0}
          max={100}
          suffix="vh"
          onChange={(v) => set({ heightVh: v })}
        />
        <NumberSlider
          label="Min height"
          value={props.minHeight ?? 0}
          max={900}
          step={10}
          onChange={(v) => set({ minHeight: v })}
        />
        <Segmented
          label="Vertical placement"
          value={props.valign ?? "top"}
          onChange={(v) => set({ valign: v })}
          options={[
            { label: "Top", value: "top" as const },
            { label: "Middle", value: "center" as const },
            { label: "Bottom", value: "bottom" as const },
            { label: "Split", value: "between" as const, title: "First child at top, last at bottom" },
          ]}
        />
      </Group>

      <Group title="Background">
        <MediaControl label="Background image" value={props.bgImage ?? ""} onChange={(v) => set({ bgImage: v })} />
        <Segmented
          label="Gradient scrim"
          value={props.scrim ?? "none"}
          onChange={(v) => set({ scrim: v })}
          options={[
            { label: "None", value: "none" as const },
            { label: "Bottom", value: "bottom" as const },
            { label: "Left", value: "left" as const },
            { label: "Both", value: "both" as const },
          ]}
        />
        <NumberSlider
          label="Scrim strength"
          value={props.scrimStrength ?? 75}
          max={100}
          suffix="%"
          onChange={(v) => set({ scrimStrength: v })}
        />
        <NumberSlider
          label="Flat overlay"
          value={props.overlay ?? 0}
          max={90}
          suffix="%"
          onChange={(v) => set({ overlay: v })}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Section.craft = {
  displayName: "Section",
  props: defaultsFor("Section"),
  related: { settings: SectionSettings },
};


/* ---------------- Row (flex, canvas) ---------------- */

interface RowBlockProps {
  style?: BlockStyle;
  gap?: number;
  wrap?: boolean;
  justify?: "start" | "center" | "end" | "between";
  vAlign?: "start" | "center" | "end" | "stretch";
  children?: React.ReactNode;
}

export function Row({ children, ...props }: RowBlockProps) {
  const {
    connectors: { connect },
  } = useNode();
  return (
    <div ref={(r) => { if (r) connect(r); }}>
      <RowView {...props}>{children ?? <div className="nb-empty-slot" />}</RowView>
    </div>
  );
}

function RowSettings() {
  const { props, set, setStyle } = useBlockProps<RowBlockProps>();
  return (
    <>
      <Group title="Row">
        <NumberSlider label="Gap" value={props.gap ?? 16} max={80} onChange={(v) => set({ gap: v })} />
        <Segmented
          label="Distribute"
          value={props.justify ?? "start"}
          onChange={(v) => set({ justify: v })}
          options={[
            { label: "Start", value: "start" as const },
            { label: "Centre", value: "center" as const },
            { label: "End", value: "end" as const },
            { label: "Space", value: "between" as const },
          ]}
        />
        <Segmented
          label="Align"
          value={props.vAlign ?? "center"}
          onChange={(v) => set({ vAlign: v })}
          options={[
            { label: "Top", value: "start" as const },
            { label: "Middle", value: "center" as const },
            { label: "Bottom", value: "end" as const },
            { label: "Fill", value: "stretch" as const },
          ]}
        />
        <FieldRow label="Wrapping">
          <label className="flex items-center gap-2 text-[13px] text-neutral-700">
            <input
              type="checkbox"
              checked={props.wrap !== false}
              onChange={(e) => set({ wrap: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
            Wrap onto the next line
          </label>
        </FieldRow>
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Row.craft = {
  displayName: "Row",
  props: defaultsFor("Row"),
  related: { settings: RowSettings },
};


/* ---------------- Card (canvas container) ---------------- */

interface CardBlockProps {
  style?: BlockStyle;
  bg?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
  padding?: number;
  paddingX?: number;
  paddingY?: number;
  shadow?: "none" | "sm" | "md" | "lg";
  hover?: "none" | "lift" | "border" | "shadow";
  fullHeight?: boolean;
  children?: React.ReactNode;
}

export function Card({ children, ...props }: CardBlockProps) {
  const {
    connectors: { connect },
  } = useNode();
  return (
    <div ref={(r) => { if (r) connect(r); }} className="h-full">
      <CardView {...props}>{children ?? <div className="nb-empty-slot" />}</CardView>
    </div>
  );
}

function CardSettings() {
  const { props, set, setStyle } = useBlockProps<CardBlockProps>();
  return (
    <>
      <Group title="Card">
        <ColorControl label="Background" value={props.bg ?? ""} onChange={(v) => set({ bg: v })} />
        <ColorControl label="Border" value={props.borderColor ?? ""} onChange={(v) => set({ borderColor: v })} />
        <NumberSlider label="Border width" value={props.borderWidth ?? 1} max={6} onChange={(v) => set({ borderWidth: v })} />
        <NumberSlider label="Corner radius" value={props.radius ?? 14} max={999} onChange={(v) => set({ radius: v })} />
        <NumberSlider label="Inner padding" value={props.padding ?? 24} max={80} onChange={(v) => set({ padding: v })} />
        <NumberSlider label="Padding — horizontal" value={props.paddingX ?? 0} max={80} onChange={(v) => set({ paddingX: v })} />
        <NumberSlider label="Padding — vertical" value={props.paddingY ?? 0} max={80} onChange={(v) => set({ paddingY: v })} />
        <Segmented
          label="Shadow"
          value={props.shadow ?? "none"}
          onChange={(v) => set({ shadow: v })}
          options={[
            { label: "None", value: "none" as const },
            { label: "S", value: "sm" as const },
            { label: "M", value: "md" as const },
            { label: "L", value: "lg" as const },
          ]}
        />
        <Segmented
          label="On hover"
          value={props.hover ?? "none"}
          onChange={(v) => set({ hover: v })}
          options={[
            { label: "None", value: "none" as const },
            { label: "Lift", value: "lift" as const },
            { label: "Border", value: "border" as const },
            { label: "Shadow", value: "shadow" as const },
          ]}
        />
        <FieldRow label="Height">
          <label className="flex items-center gap-2 text-[13px] text-neutral-700">
            <input
              type="checkbox"
              checked={props.fullHeight !== false}
              onChange={(e) => set({ fullHeight: e.target.checked })}
              className="h-4 w-4 accent-indigo-600"
            />
            Match the tallest card in the row
          </label>
        </FieldRow>
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Card.craft = {
  displayName: "Card",
  props: defaultsFor("Card"),
  related: { settings: CardSettings },
};

/** The drop target inside each column. */

export function ColumnDrop({ children }: { children?: React.ReactNode }) {
  const {
    connectors: { connect },
  } = useNode();
  return (
    <div ref={(r) => { if (r) connect(r); }} style={{ minHeight: 40 }}>
      {children ?? <div className="nb-empty-slot" />}
    </div>
  );
}
ColumnDrop.craft = { displayName: "Column", rules: { canDrag: () => false } };


/* ---------------- Columns ---------------- */

interface ColumnsBlockProps {
  style?: BlockStyle;
  count?: number;
  gap?: number;
  widths?: number[];
}

export function Columns({ count = 2, gap = 24, widths, style }: ColumnsBlockProps) {
  const n = Math.max(1, Math.min(6, count));
  const slots: Record<string, React.ReactNode> = {};
  for (let i = 0; i < n; i++) {
    slots[`col-${i}`] = <Element id={`col-${i}`} is={ColumnDrop} canvas />;
  }
  return (
    <BlockShell label="Columns">
      <ColumnsView count={n} gap={gap} widths={widths} style={style} slots={slots} />
    </BlockShell>
  );
}

function ColumnsSettings() {
  const { props, set, setStyle } = useBlockProps<ColumnsBlockProps>();
  const n = props.count ?? 2;
  const widths = props.widths ?? Array.from({ length: n }, () => 1);
  return (
    <>
      <Group title="Columns">
        <Segmented
          label="Count"
          value={n}
          onChange={(v) => set({ count: v, widths: Array.from({ length: v }, () => 1) })}
          options={[
            { label: "1", value: 1 },
            { label: "2", value: 2 },
            { label: "3", value: 3 },
            { label: "4", value: 4 },
            { label: "5", value: 5 },
            { label: "6", value: 6 },
          ]}
        />
        <NumberSlider label="Gap" value={props.gap ?? 24} max={120} onChange={(v) => set({ gap: v })} />
        <FieldRow label="Column widths">
          <div className="space-y-2">
            {Array.from({ length: n }).map((_, i) => (
              <NumberSlider
                key={i}
                label={`Column ${i + 1}`}
                value={widths[i] ?? 1}
                min={1}
                max={6}
                suffix="fr"
                onChange={(v) => {
                  const next = [...widths];
                  next[i] = v;
                  set({ widths: next });
                }}
              />
            ))}
          </div>
        </FieldRow>
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}

Columns.craft = {
  displayName: "Columns",
  props: defaultsFor("Columns"),
  related: { settings: ColumnsSettings },
};

