"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Images, Plus, Trash2, Upload } from "lucide-react";
import { COLOR_SWATCHES, defaultStyle, type BlockStyle } from "@/blocks/style";

// ============================================================
// Reusable inspector controls (right sidebar).
// Deliberately plain + dense, in the spirit of a real block
// editor sidebar: numeric sliders, colour swatches, segmented
// toggles — not a wall of text inputs.
// ============================================================

export function Group({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-neutral-200">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-[13px] font-semibold text-neutral-800 hover:bg-neutral-50"
      >
        {title}
        <ChevronDown
          size={14}
          className={`text-neutral-400 transition-transform ${open ? "" : "-rotate-90"}`}
        />
      </button>
      {open && <div className="space-y-3 px-4 pb-4">{children}</div>}
    </div>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-neutral-500">
        {label}
      </div>
      {children}
    </div>
  );
}

export function NumberSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 200,
  step = 1,
  suffix = "px",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">
          {label}
        </span>
        <span className="text-[11px] tabular-nums text-neutral-500">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-600"
      />
    </div>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Row label={label}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-[13px] outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
      />
    </Row>
  );
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { label: ReactNode; value: T; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <Row label={label}>
      <div className="flex overflow-hidden rounded-md border border-neutral-300">
        {options.map((o, i) => (
          <button
            key={String(o.value)}
            type="button"
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`flex-1 px-2 py-1.5 text-[12px] font-medium transition-colors ${
              i > 0 ? "border-l border-neutral-300" : ""
            } ${
              value === o.value
                ? "bg-indigo-600 text-white"
                : "bg-white text-neutral-600 hover:bg-neutral-50"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </Row>
  );
}

export function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Row label={label}>
      <div className="flex flex-wrap items-center gap-1.5">
        {COLOR_SWATCHES.map((c) => {
          const active = (value || "") === c.value;
          return (
            <button
              key={c.name}
              type="button"
              title={c.name}
              onClick={() => onChange(c.value)}
              className={`h-6 w-6 rounded-full border transition-transform ${
                active ? "scale-110 ring-2 ring-indigo-500 ring-offset-1" : "border-neutral-300"
              }`}
              style={{
                background: c.value || "transparent",
                backgroundImage: c.value
                  ? undefined
                  : "linear-gradient(45deg,#ddd 25%,transparent 25%,transparent 75%,#ddd 75%),linear-gradient(45deg,#ddd 25%,transparent 25%,transparent 75%,#ddd 75%)",
                backgroundSize: c.value ? undefined : "6px 6px",
                backgroundPosition: c.value ? undefined : "0 0,3px 3px",
              }}
            />
          );
        })}
        <input
          type="color"
          value={value || "#ffffff"}
          onChange={(e) => onChange(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-neutral-300 bg-white p-0"
          title="Custom colour"
        />
      </div>
    </Row>
  );
}

/** Largest image edge after the in-browser resize, and the most a single
 * upload may weigh: a serverless request body tops out at 4.5 MB. */
const UPLOAD_MAX_EDGE = 2400;
const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Phone photos are often 5-10 MB: too big to upload through a serverless
 * function, and far heavier than a web page needs. Re-encode to WebP at most
 * UPLOAD_MAX_EDGE px on the long side; keep the original when that is not
 * smaller (or the browser cannot decode it, e.g. HEIC).
 */
async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, UPLOAD_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

/**
 * The prop that holds an image's alt text: "src" -> "alt", any other key
 * -> key + "Alt" ("image" -> "imageAlt"). Returns null when the block has no
 * such prop (the image is decorative, e.g. a section background).
 */
export function altKeyFor(key: string, keys: string[]): string | null {
  const k = key === "src" ? "alt" : `${key}Alt`;
  return keys.includes(k) ? k : null;
}

/** The alt text box shown right under an image (2026-11-28). */
export function AltInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="mb-2 mt-1 block">
      <span className="mb-0.5 block text-[11px] font-medium text-neutral-500">
        Alt text <span className="font-normal text-neutral-400">(describe the photo for screen readers and search engines)</span>
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. A candlelit table inside a dome at sunset"
        className={`w-full rounded-md border px-2 py-1 text-[12px] outline-none focus:border-indigo-500 ${value.trim() ? "border-neutral-300" : "border-amber-400 bg-amber-50"}`}
      />
    </label>
  );
}

type LibraryItem = { url: string; type: "image" | "video"; label: string; alt?: string };

/** Uploaded media first (newest first), then the site's own files. */
async function loadLibrary(accept: "image" | "video"): Promise<LibraryItem[]> {
  const items: LibraryItem[] = [];
  try {
    const res = await fetch("/api/media?limit=200&sort=-createdAt&depth=0", { credentials: "include" });
    const data = (await res.json()) as { docs?: { url?: string; filename?: string; mimeType?: string; alt?: string }[] };
    for (const d of data.docs ?? []) {
      if (d.url) items.push({ url: d.url, type: d.mimeType?.startsWith("video/") ? "video" : "image", label: d.filename ?? d.url, alt: d.alt || undefined });
    }
  } catch {
    /* the site's own files are still listed below */
  }
  const site = (await import("./site-media.json")).default as { url: string; type: "image" | "video" }[];
  for (const m of site) items.push({ ...m, label: m.url.slice(1) });
  return items.filter((m) => m.type === accept);
}

function MediaLibrary({ accept, current, onPick }: { accept: "image" | "video"; current: string; onPick: (url: string, alt?: string) => void }) {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    loadLibrary(accept).then((l) => live && setItems(l));
    return () => {
      live = false;
    };
  }, [accept]);
  const shown = (items ?? []).filter((m) => m.label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="mt-1.5 rounded-lg border border-neutral-200 p-1.5">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={`Search ${accept === "video" ? "videos" : "images"}…`}
        className="mb-1.5 w-full rounded-md border border-neutral-300 px-2 py-1 text-[12px] outline-none focus:border-indigo-500"
      />
      {items === null ? (
        <p className="py-3 text-center text-[11px] text-neutral-400">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="py-3 text-center text-[11px] text-neutral-400">Nothing found.</p>
      ) : (
        <div className="grid max-h-64 grid-cols-3 gap-1 overflow-y-auto">
          {shown.map((m) => (
            <button
              key={m.url}
              type="button"
              title={m.label}
              onClick={() => onPick(m.url, m.alt)}
              className={`aspect-square overflow-hidden rounded border bg-neutral-100 ${m.url === current ? "border-indigo-500 ring-2 ring-indigo-400" : "border-neutral-200 hover:border-indigo-400"}`}
            >
              {m.type === "video" ? (
                <video src={m.url} muted preload="metadata" className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Image (or video) field: shows the current file, uploads a new one into the
 * Media library, or picks one already there or among the site's own files.
 * No path typing: editors cannot know, or upload to, a file path.
 */
export function MediaControl({
  label,
  value,
  onChange,
  accept = "image",
  onLibraryAlt,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  accept?: "image" | "video";
  /** Called with the library item's alt text when one with alt text is picked. */
  onLibraryAlt?: (alt: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState(false);

  // Uploads into Payload's Media collection, so images land in the
  // same library the rest of the admin uses (and get resized).
  const upload = async (picked: File) => {
    setBusy(true);
    setError(null);
    try {
      const file = await shrinkImage(picked);
      if (file.size > UPLOAD_MAX_BYTES) {
        setError("That file is too large (max 4 MB). Try a smaller photo.");
        setBusy(false);
        return;
      }
      const body = new FormData();
      body.append("file", file);
      // Deliberately no alt. Defaulting it to the filename produced alt text
      // like "IMG_4821.jpg" — useless to a screen reader, and worse than
      // blank because it passes every automated check that looks for the
      // attribute's presence. Left empty so the gap is visible and can be
      // filled in the media library or on the block itself.
      body.append("_payload", JSON.stringify({}));
      const res = await fetch("/api/media", { method: "POST", body, credentials: "include" });
      const data = await res.json().catch(() => null);
      const url = data?.doc?.url ?? data?.url;
      if (!res.ok || !url) setError(data?.errors?.[0]?.message ?? "Upload failed");
      else {
        onChange(url);
        setBrowsing(false);
      }
    } catch {
      setError("Upload failed");
    }
    setBusy(false);
  };

  const fileName = value ? decodeURIComponent(value.split("?")[0].split("/").pop() ?? "") : "";

  return (
    <Row label={label}>
      {value ? (
        <div className="mb-2 flex items-center gap-2">
          {accept === "video" ? (
            <video src={value} muted preload="metadata" className="h-12 w-16 rounded border border-neutral-200 object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-12 w-16 rounded border border-neutral-200 object-cover" />
          )}
          <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-500" title={fileName}>
            {fileName}
          </span>
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
            title="Remove"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1.5">
        {accept === "image" ? (
          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 py-2 text-[12px] font-medium text-neutral-600 hover:border-indigo-400 hover:text-indigo-600">
            <Upload size={13} />
            {busy ? "Uploading…" : value ? "Replace" : "Upload"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </label>
        ) : null}
        <button
          type="button"
          onClick={() => setBrowsing((b) => !b)}
          className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[12px] font-medium ${accept === "image" ? "" : "col-span-2 "}${browsing ? "border-indigo-400 text-indigo-600" : "border-neutral-300 text-neutral-600 hover:border-indigo-400 hover:text-indigo-600"}`}
        >
          <Images size={13} />
          {browsing ? "Close library" : "Choose from library"}
        </button>
      </div>
      {browsing ? (
        <MediaLibrary
          accept={accept}
          current={value}
          onPick={(url, alt) => {
            onChange(url);
            if (alt) onLibraryAlt?.(alt);
            setBrowsing(false);
          }}
        />
      ) : null}
      {error && <p className="mt-1 text-[11px] text-red-600">{error}</p>}
    </Row>
  );
}

/** Repeatable rows for a `list` prop (chips, stats, …). */
export function ListControl({
  label,
  value,
  fields,
  onChange,
}: {
  label: string;
  value: Record<string, unknown>[];
  // `kind` defaults to a text input; "boolean" renders a checkbox so a list
  // entry can carry a real true/false (e.g. a form field's "required"), and
  // "image" / "video" render the media picker.
  fields: Record<string, { default: unknown; description?: string; kind?: "text" | "boolean" | "image" | "video" }>;
  onChange: (next: Record<string, unknown>[]) => void;
}) {
  const items = Array.isArray(value) ? value : [];
  const keys = Object.keys(fields);
  // Alt props are shown under their image instead of on their own.
  const altFor = new Set(keys.filter((k) => fields[k].kind === "image").map((k) => altKeyFor(k, keys)).filter((k): k is string => Boolean(k)));

  const update = (i: number, key: string, v: string | boolean) => {
    const next = items.map((it, j) => (j === i ? { ...it, [key]: v } : it));
    onChange(next);
  };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <Row label={label}>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="rounded-lg border border-neutral-200 p-2">
            {keys.map((key) =>
              altFor.has(key) ? null : fields[key].kind === "image" || fields[key].kind === "video" ? (
                <div key={key} className="mb-1.5">
                  <MediaControl
                    label={fields[key].description ?? key}
                    value={String(item[key] ?? "")}
                    accept={fields[key].kind as "image" | "video"}
                    onChange={(v) => update(i, key, v)}
                    onLibraryAlt={(alt) => {
                      const ak = altKeyFor(key, keys);
                      if (ak && !String(item[ak] ?? "").trim()) update(i, ak, alt);
                    }}
                  />
                  {fields[key].kind === "image" && altKeyFor(key, keys) ? (
                    <AltInput value={String(item[altKeyFor(key, keys)!] ?? "")} onChange={(v) => update(i, altKeyFor(key, keys)!, v)} />
                  ) : null}
                </div>
              ) : fields[key].kind === "boolean" ? (
                <label key={key} className="mb-1 flex items-center gap-2 text-[12px] text-neutral-600">
                  <input
                    type="checkbox"
                    checked={Boolean(item[key])}
                    onChange={(e) => update(i, key, e.target.checked)}
                    className="accent-indigo-600"
                  />
                  {fields[key].description ?? key}
                </label>
              ) : (
                <input
                  key={key}
                  value={String(item[key] ?? "")}
                  placeholder={fields[key].description ?? key}
                  onChange={(e) => update(i, key, e.target.value)}
                  className="mb-1 w-full rounded-md border border-neutral-300 px-2 py-1 text-[12px] outline-none focus:border-indigo-500"
                />
              ),
            )}
            <div className="flex items-center justify-end gap-0.5">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} title="Move up" className="rounded p-1 text-neutral-400 hover:bg-neutral-100 disabled:opacity-25">
                <ChevronUp size={12} />
              </button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === items.length - 1} title="Move down" className="rounded p-1 text-neutral-400 hover:bg-neutral-100 disabled:opacity-25">
                <ChevronDown size={12} />
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} title="Remove" className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-red-600">
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            onChange([...items, Object.fromEntries(keys.map((k) => [k, fields[k].default]))])
          }
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 py-1.5 text-[12px] font-medium text-neutral-600 hover:border-indigo-400 hover:text-indigo-600"
        >
          <Plus size={12} /> Add
        </button>
      </div>
    </Row>
  );
}

/* ---------------- shared style block ---------------- */

export function StyleControls({
  value,
  onChange,
}: {
  value?: BlockStyle;
  onChange: (patch: Partial<BlockStyle>) => void;
}) {
  const s = { ...defaultStyle, ...(value ?? {}) };
  return (
    <>
      <Group title="Layout">
        <Segmented
          label="Align"
          value={s.align ?? "left"}
          onChange={(v) => onChange({ align: v })}
          options={[
            { label: "Left", value: "left" as const },
            { label: "Center", value: "center" as const },
            { label: "Right", value: "right" as const },
          ]}
        />
        <NumberSlider
          label="Max content width"
          value={s.maxWidth ?? 0}
          min={0}
          max={1600}
          step={20}
          onChange={(v) => onChange({ maxWidth: v })}
        />
      </Group>

      <Group title="Spacing">
        <NumberSlider label="Padding top" value={s.pt ?? 0} max={200} onChange={(v) => onChange({ pt: v })} />
        <NumberSlider label="Padding bottom" value={s.pb ?? 0} max={200} onChange={(v) => onChange({ pb: v })} />
        <NumberSlider label="Padding left" value={s.pl ?? 0} max={200} onChange={(v) => onChange({ pl: v })} />
        <NumberSlider label="Padding right" value={s.pr ?? 0} max={200} onChange={(v) => onChange({ pr: v })} />
        <NumberSlider label="Margin top" value={s.mt ?? 0} min={-100} max={200} onChange={(v) => onChange({ mt: v })} />
        <NumberSlider label="Margin bottom" value={s.mb ?? 0} min={-100} max={200} onChange={(v) => onChange({ mb: v })} />
      </Group>

      <Group title="Colour">
        <ColorControl label="Background" value={s.bg ?? ""} onChange={(v) => onChange({ bg: v })} />
        <ColorControl label="Text" value={s.color ?? ""} onChange={(v) => onChange({ color: v })} />
        <NumberSlider
          label="Corner radius"
          value={s.radius ?? 0}
          max={80}
          onChange={(v) => onChange({ radius: v })}
        />
      </Group>
    </>
  );
}
