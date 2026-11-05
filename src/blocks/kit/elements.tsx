"use client";

// Small standalone blocks: Spacer, Divider and the FAQ block.

import { SpacerView, DividerView, FaqView, FormView, LinkListView, type FormFieldInput } from "../views";
import { type BlockStyle } from "../style";
import { defaultsFor } from "../manifest";
import { Group, NumberSlider, Segmented, TextInput, ColorControl, StyleControls, ListControl } from "@/editor/controls";
import { BlockShell, useBlockProps } from "./shell";

/* ---------------- Spacer / Divider ---------------- */

export function Spacer({ height }: { height?: number }) {
  return (
    <BlockShell label="Spacer">
      <SpacerView height={height} />
    </BlockShell>
  );
}
function SpacerSettings() {
  const { props, set } = useBlockProps<{ height?: number }>();
  return (
    <Group title="Spacer">
      <NumberSlider label="Height" value={props.height ?? 48} max={400} onChange={(v) => set({ height: v })} />
    </Group>
  );
}
Spacer.craft = { displayName: "Spacer", props: defaultsFor("Spacer"), related: { settings: SpacerSettings } };

interface DividerBlockProps {
  style?: BlockStyle;
  thickness?: number;
  lineColor?: string;
  width?: number;
}

export function Divider(props: DividerBlockProps) {
  return (
    <BlockShell label="Divider">
      <DividerView {...props} />
    </BlockShell>
  );
}
function DividerSettings() {
  const { props, set, setStyle } = useBlockProps<DividerBlockProps>();
  return (
    <>
      <Group title="Divider">
        <NumberSlider label="Thickness" value={props.thickness ?? 1} min={1} max={12} onChange={(v) => set({ thickness: v })} />
        <NumberSlider label="Width" value={props.width ?? 100} min={10} max={100} suffix="%" onChange={(v) => set({ width: v })} />
        <ColorControl label="Colour" value={props.lineColor ?? ""} onChange={(v) => set({ lineColor: v })} />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}
Divider.craft = {
  displayName: "Divider",
  props: defaultsFor("Divider"),
  related: { settings: DividerSettings },
};


interface FaqBlockProps {
  style?: BlockStyle;
  heading?: string;
  headingSize?: number;
  questionSize?: number;
  answerSize?: number;
  gap?: number;
  dividers?: "on" | "off";
  items?: { question?: string; answer?: string }[];
}

export function Faq(props: FaqBlockProps) {
  return (
    <BlockShell label="FAQ">
      <FaqView {...props} />
    </BlockShell>
  );
}
function FaqSettings() {
  const { props, set, setStyle } = useBlockProps<FaqBlockProps>();
  return (
    <>
      <Group title="FAQ">
        <TextInput label="Heading" value={props.heading ?? ""} onChange={(v) => set({ heading: v })} />
        <ListControl
          label="Questions"
          value={(props.items ?? []) as unknown as Record<string, unknown>[]}
          fields={{
            question: { default: "A question?" },
            answer: { default: "An answer." },
          }}
          onChange={(next) => set({ items: next as unknown as FaqBlockProps["items"] })}
        />
      </Group>
      <Group title="Type">
        <NumberSlider label="Heading" value={props.headingSize ?? 30} min={14} max={80} onChange={(v) => set({ headingSize: v })} />
        <NumberSlider label="Question" value={props.questionSize ?? 17} min={12} max={32} onChange={(v) => set({ questionSize: v })} />
        <NumberSlider label="Answer" value={props.answerSize ?? 15} min={12} max={24} onChange={(v) => set({ answerSize: v })} />
        <NumberSlider label="Gap" value={props.gap ?? 18} min={0} max={60} onChange={(v) => set({ gap: v })} />
        <Segmented
          label="Dividers"
          value={props.dividers ?? "on"}
          options={[
            { label: "On", value: "on" as const },
            { label: "Off", value: "off" as const },
          ]}
          onChange={(v) => set({ dividers: v as "on" | "off" })}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}
Faq.craft = {
  displayName: "FAQ",
  props: defaultsFor("Faq"),
  related: { settings: FaqSettings },
};


/* ---------------- Form ---------------- */

interface FormBlockProps {
  style?: BlockStyle;
  formName?: string;
  submitLabel?: string;
  successMessage?: string;
  fields?: FormFieldInput[];
}

export function Form(props: FormBlockProps) {
  return (
    <BlockShell label="Form">
      {/* preview: the canvas shows the fields but must not fire a real POST. */}
      <FormView {...props} preview />
    </BlockShell>
  );
}
function FormSettings() {
  const { props, set, setStyle } = useBlockProps<FormBlockProps>();
  return (
    <>
      <Group title="Form">
        <TextInput label="Name" value={props.formName ?? ""} onChange={(v) => set({ formName: v })} />
        <TextInput label="Button" value={props.submitLabel ?? ""} onChange={(v) => set({ submitLabel: v })} />
        <TextInput
          label="Success"
          value={props.successMessage ?? ""}
          onChange={(v) => set({ successMessage: v })}
        />
        <ListControl
          label="Fields"
          value={(props.fields ?? []) as unknown as Record<string, unknown>[]}
          fields={{
            label: { default: "Field" },
            name: { default: "field" },
            type: { default: "text" },
            required: { default: true, kind: "boolean", description: "Required" },
          }}
          onChange={(next) => set({ fields: next as unknown as FormBlockProps["fields"] })}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}
Form.craft = {
  displayName: "Form",
  props: defaultsFor("Form"),
  related: { settings: FormSettings },
};


/* ---------------- Links ---------------- */

interface LinkListBlockProps {
  style?: BlockStyle;
  heading?: string;
  headingSize?: number;
  items?: { label?: string; href?: string; description?: string }[];
}

export function LinkList(props: LinkListBlockProps) {
  return (
    <BlockShell label="Links">
      <LinkListView {...props} />
    </BlockShell>
  );
}
function LinkListSettings() {
  const { props, set, setStyle } = useBlockProps<LinkListBlockProps>();
  return (
    <>
      <Group title="Links">
        <TextInput label="Heading" value={props.heading ?? ""} onChange={(v) => set({ heading: v })} />
        <NumberSlider label="Heading size" value={props.headingSize ?? 22} min={12} max={60} onChange={(v) => set({ headingSize: v })} />
        <ListControl
          label="Links"
          value={(props.items ?? []) as unknown as Record<string, unknown>[]}
          fields={{
            label: { default: "Page title" },
            href: { default: "/" },
            description: { default: "" },
          }}
          onChange={(next) => set({ items: next as unknown as LinkListBlockProps["items"] })}
        />
      </Group>
      <StyleControls value={props.style} onChange={setStyle} />
    </>
  );
}
LinkList.craft = {
  displayName: "Links",
  props: defaultsFor("Links"),
  related: { settings: LinkListSettings },
};

