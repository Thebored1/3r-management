"use client";

// Editor side of the 3R blocks. Every block is wired the same way from its
// schema: its fields become the settings panel, its text is typed on the page.

import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Element, useNode } from "@craftjs/core";
import { LayoutTemplate, Box, Type, Heading1, SquareMenu, Image as ImageIcon, IdCard, MousePointerClick, Hash, List, BadgeCheck, Minus, UserRound, HelpCircle, PanelLeft, Milestone, History, MapPin, Mails } from "lucide-react";
import { defaultsFor, type PropSpec } from "../manifest";
import { ColumnDrop } from "../kit/containers";
import { BlockToolbar, useBlockProps } from "../kit/shell";
import { AltInput, altKeyFor, Group, ListControl, MediaControl, NumberSlider, Row, Segmented, TextInput } from "@/editor/controls";
import { sanitizeHtml } from "@/lib/doc";
import icons from "@/site/icons.json";
import sections from "@/site/sections.json";
import { SITE_SCHEMA } from "./schema";
import { SITE_VIEWS, SvgIcon, type Edit } from "./views";

type Props = Record<string, unknown>;

/** Text you type straight onto the page. The DOM owns it while focused. */
function Typed({ value, html, onChange }: { value: string; html?: boolean; onChange: (v: string) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    if (html) { const clean = sanitizeHtml(value); if (el.innerHTML !== clean) el.innerHTML = clean; }
    else if (el.textContent !== value) el.textContent = value;
  }, [value, html]);
  return (
    <span
      ref={ref} contentEditable suppressContentEditableWarning spellCheck style={{ outline: "none", minWidth: 4, display: html && /<(p|h[1-6]|ul|ol|blockquote)\b/i.test(value) ? "block" : undefined }}
      onInput={(e) => onChange(html ? sanitizeHtml(e.currentTarget.innerHTML) : e.currentTarget.textContent ?? "")}
      onKeyDown={(e) => { if (e.key === "Enter" && !html) e.preventDefault(); e.stopPropagation(); }}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
    />
  );
}

/** The toolbar floats over the page, so it cannot shift the block's layout. */
function FloatingToolbar({ target, label }: { target: RefObject<HTMLDivElement | null>; label: string }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      const box = target.current?.getBoundingClientRect(), view = target.current?.closest("main")?.getBoundingClientRect();
      if (box && view) {
        const shown = box.bottom > view.top && box.top < view.bottom;
        const next = shown ? { left: Math.round(Math.max(view.left, box.left)), top: Math.round(Math.max(view.top + 4, box.top - 36)) } : null;
        setAt((old) => (old?.left === next?.left && old?.top === next?.top ? old : next));
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return at && createPortal(<BlockToolbar label={label} className="fixed z-50" style={at} />, document.body);
}

const LABELS: Record<string, string> = {
  html: "Text", tag: "Heading level", titleTag: "Heading level", href: "Link", src: "Photo", photo: "Photo", bio: "Biography", styleId: "Design style",
  classes: "Layout classes", anchor: "Link name", animation: "Entrance", boxed: "Width", items: "Items", submitLabel: "Button text",
  bgImage: "Background photo", bgImageTablet: "Background on tablets", bgImageMobile: "Background on phones", duration: "Count-up time (ms)",
};
const pretty = (key: string) => LABELS[key] ?? key.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase());
const DESIGN = new Set(["styleId", "classes", "anchor", "animation"]);

function Field({ name, spec, value, set, props, keys }: { name: string; spec: PropSpec; value: unknown; set: (patch: Props) => void; props: Props; keys: string[] }) {
  const label = pretty(name);
  const put = (v: unknown) => set({ [name]: v });
  if (spec.media) {
    const alt = altKeyFor(name, keys);
    return (
      <>
        <MediaControl label={label} value={String(value ?? "")} accept={spec.media} onChange={put} onLibraryAlt={alt ? (v) => set({ [alt]: v }) : undefined} />
        {alt && <AltInput value={String(props[alt] ?? "")} onChange={(v) => set({ [alt]: v })} />}
      </>
    );
  }
  if (name === "icon") {
    return (
      <Row label="Icon">
        <div className="grid max-h-40 grid-cols-6 gap-1 overflow-y-auto">
          {["", ...Object.keys(icons)].map((n) => (
            <button key={n || "none"} type="button" title={n || "No icon"} onClick={() => put(n)}
              className={`grid aspect-square place-items-center rounded border p-1 [&_svg]:h-4 [&_svg]:w-4 ${n === value ? "border-indigo-500 ring-1 ring-indigo-400" : "border-neutral-200"}`}>
              {n ? <SvgIcon name={n} /> : "–"}
            </button>
          ))}
        </div>
      </Row>
    );
  }
  switch (spec.kind) {
    case "boolean":
      return (
        <label className="flex items-center gap-2 text-[13px] text-neutral-700">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => put(e.target.checked)} className="h-4 w-4 accent-indigo-600" />{spec.description}
        </label>
      );
    case "number":
      return <NumberSlider label={label} value={Number(value ?? 0)} min={spec.min ?? 0} max={spec.max ?? Math.max(1000, Number(value ?? 0) * 2)} suffix="" onChange={put} />;
    case "enum":
      return <Segmented label={label} value={String(value)} onChange={put} options={(spec.options ?? []).map((o) => ({ label: String(o), value: String(o) }))} />;
    case "list": {
      const fields = Object.fromEntries(Object.entries(spec.itemFields ?? {}).map(([k, f]) => [k, { default: f.default, description: f.description, kind: f.media ?? (f.kind === "boolean" ? ("boolean" as const) : ("text" as const)) }]));
      return <ListControl label={label} value={(value as Props[]) ?? []} fields={fields} onChange={put} />;
    }
    case "text":
    case "html":
      return (
        <Row label={label}>
          <textarea value={String(value ?? "")} rows={4} onChange={(e) => put(e.target.value)} onBlur={(e) => spec.kind === "html" && put(sanitizeHtml(e.target.value))}
            className="w-full rounded-md border border-neutral-300 px-2 py-1 text-[12px] outline-none focus:border-indigo-500" />
        </Row>
      );
    default:
      return <TextInput label={label} value={String(value ?? "")} onChange={put} />;
  }
}

function settingsFor(type: string) {
  const specs = Object.entries(SITE_SCHEMA[type].props);
  const keys = specs.map(([k]) => k);
  const alts = new Set(keys.map((k) => altKeyFor(k, keys)).filter(Boolean));
  const content = specs.filter(([k]) => !DESIGN.has(k) && !alts.has(k));
  const design = specs.filter(([k]) => DESIGN.has(k));
  return function SiteSettingsPanel() {
    const { props, set } = useBlockProps<Props>();
    const field = ([k, spec]: [string, PropSpec]) => <Field key={k} name={k} spec={spec} value={props[k]} set={set} props={props} keys={keys} />;
    return (
      <>
        {content.length > 0 && <Group title="Content">{content.map(field)}</Group>}
        {design.length > 0 && <Group title="Design" defaultOpen={false}>{design.map(field)}</Group>}
      </>
    );
  };
}

const at = (props: Props, path: string): unknown => path.split(".").reduce<unknown>((o, k) => (o as Props | undefined)?.[k], props);

function makeBlock(type: string) {
  const View = SITE_VIEWS[type];
  const spec = SITE_SCHEMA[type];
  function SiteBlock({ children, ...props }: Props & { children?: ReactNode }) {
    const { connectors: { connect }, actions: { setProp }, selected, hovered, root } = useNode((n) => ({ selected: n.events.selected, hovered: n.events.hovered, root: !n.data.parent }));
    const el = useRef<HTMLDivElement | null>(null);
    // Stable, so a re-render does not detach and reattach the element: Craft
    // counts each attachment as a change to the page.
    const attach = useMemo(() => ({ ref: (r: HTMLDivElement | null) => { el.current = r; if (r) connect(r); } }), [connect]);
    useEffect(() => {
      if (el.current) el.current.style.outline = selected ? "2px solid #4f46e5" : hovered ? "1px solid rgb(79 70 229 / 0.4)" : "";
    }, [selected, hovered]);
    const edit: Edit = (path, html) => (
      <Typed html={html} value={String(at(props, path) ?? "")}
        onChange={(v) => setProp((p: Props) => {
          const steps = path.split(".");
          const last = steps.pop() as string;
          (steps.reduce<unknown>((o, k) => (o as Props)[k], p) as Props)[last] = v;
        }, 500)} />
    );
    const slots = Object.fromEntries((spec.slots?.(props) ?? []).map((s) => [s, <Element key={s} id={s} is={ColumnDrop} canvas />]));
    return (
      <>
        <View {...props} slots={slots} edit={edit} attach={attach}>
          {spec.canvas ? children ?? <div className="nb-empty-slot" /> : null}
        </View>
        {selected && !root && <FloatingToolbar target={el} label={spec.displayName ?? type} />}
      </>
    );
  }
  SiteBlock.craft = { displayName: spec.displayName ?? type, props: defaultsFor(type), related: { settings: settingsFor(type) } };
  return SiteBlock;
}

export const siteResolver = Object.fromEntries(Object.keys(SITE_SCHEMA).map((t) => [t, makeBlock(t)]));

const ICONS: Record<string, ReactNode> = {
  RBox: <Box size={15} />, RTitle: <Heading1 size={15} />, RText: <Type size={15} />, RIconCard: <SquareMenu size={15} />, RPicture: <ImageIcon size={15} />,
  RPictureCard: <IdCard size={15} />, RButton: <MousePointerClick size={15} />, RCounter: <Hash size={15} />, RBullets: <List size={15} />, RFeature: <BadgeCheck size={15} />,
  RSectionTitle: <Minus size={15} />, RTeam: <UserRound size={15} />, RAccordion: <HelpCircle size={15} />, RTabs: <PanelLeft size={15} />, RRoadmap: <Milestone size={15} />,
  RJourney: <History size={15} />, RMap: <MapPin size={15} />, RContactForm: <Mails size={15} />,
};

export const siteBlockList = Object.keys(ICONS).map((type) => {
  const Block = siteResolver[type];
  return { name: SITE_SCHEMA[type].displayName as string, icon: ICONS[type], make: (): ReactElement => (SITE_SCHEMA[type].canvas ? <Element is={Block} canvas /> : <Block />) };
});

interface SectionDoc { type: string; props?: Props; children?: SectionDoc[] }

function build(doc: SectionDoc, key?: number): ReactElement {
  const Block = siteResolver[doc.type];
  const props = { ...defaultsFor(doc.type), ...doc.props };
  return SITE_SCHEMA[doc.type].canvas
    ? <Element key={key} is={Block} canvas {...props}>{doc.children?.map(build)}</Element>
    : <Block key={key} {...props} />;
}

/** The site's own section designs with placeholder text (src/site/sections.json). */
export const siteSectionList = (sections as { name: string; tree: SectionDoc }[]).map(({ name, tree }) => ({ name, icon: <LayoutTemplate size={15} />, make: () => build(tree) }));

/** What a new page starts from. */
export const newPage = (): ReactElement => build({ type: "RPage", children: ["Banner", "Text and photo", "Call to action"].map((n) => (sections as { name: string; tree: SectionDoc }[]).find((s) => s.name === n)!.tree) });
