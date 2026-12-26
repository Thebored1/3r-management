import {
  BLOCK_SCHEMA, defaultsFor, slotsFor, isCanvas, displayNameFor,
} from "@/blocks/manifest";
import { defaultStyle } from "@/blocks/style";

// ============================================================
// Document compiler.
//
// Agents (and the API) work in a simple, obvious tree:
//
//   { type, props, children[], slots{ name: children[] } }
//
// The editor needs Craft.js's flat node graph with ids, parent
// pointers and linkedNodes. Compiling between the two means an
// agent never hand-writes node ids or structural wrappers, and
// anything it produces is valid by construction.
// ============================================================

export interface DocNode {
  type: string;
  props?: Record<string, unknown>;
  children?: DocNode[];
  slots?: Record<string, DocNode[]>;
}

export interface CraftNode {
  type: { resolvedName: string };
  isCanvas: boolean;
  props: Record<string, unknown>;
  displayName: string;
  custom: Record<string, unknown>;
  parent?: string | null;
  hidden: boolean;
  nodes: string[];
  linkedNodes: Record<string, string>;
}

export type CraftNodes = Record<string, CraftNode>;

export interface CompileResult {
  nodes: CraftNodes;
  errors: string[];
  warnings: string[];
}

/**
 * A node id.
 *
 * Checked against the ids already issued rather than trusted to be unique:
 * a collision does not throw, it silently overwrites a node and takes its
 * subtree with it. Cheap insurance against a failure that would be extremely
 * hard to recognise from the result.
 */
function makeId(taken: Record<string, unknown>): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const id = Math.random().toString(36).slice(2, 12);
    if (!(id in taken)) return id;
  }
  // Exhausting 100 draws from 36^10 means something is badly wrong; a
  // deterministic suffix is still better than a silent overwrite.
  let n = 0;
  while (`n${n}` in taken) n += 1;
  return `n${n}`;
}

/* ---------------- html sanitising ---------------- */

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "code", "a",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "span",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  tab: "\t",
  newline: "\n",
  colon: ":",
};

/**
 * Decodes the entity forms a browser resolves inside an attribute value.
 *
 * This is the step whose absence made the URL check below defeatable: a
 * browser reads `href="&#106;avascript:…"` as `javascript:`, so a filter
 * matching the literal text never sees the scheme it is looking for.
 */
export function decodeEntities(value: string): string {
  return String(value ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** Schemes allowed to appear in an href or src. */
const SAFE_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/** A leading URL scheme, e.g. the "https" in "https://example.com". */
const SCHEME = /^([a-z][a-z0-9+.-]*):/;

/**
 * Removes the characters a browser ignores while parsing a scheme.
 *
 * Written as a code-point walk rather than a regex character class because
 * the range includes control characters, and a source file is a bad place to
 * keep those literally.
 */
function stripIgnorable(value: string): string {
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    // C0 controls and space, then DEL through the non-breaking space.
    if (code <= 0x20 || (code >= 0x7f && code <= 0xa0)) continue;
    out += ch;
  }
  return out;
}

/**
 * Whether a URL is safe to keep in an href or src.
 *
 * An allowlist of schemes rather than a blocklist of dangerous ones. The old
 * check looked for `javascript:` and so was beaten three ways at once —
 * entity encoding, an embedded tab (browsers strip control characters inside
 * a scheme), and `data:`, which was never in the list at all. Asking "is this
 * one of the four schemes we allow" has no such gaps: anything unrecognised
 * is dropped, including whatever the next bypass turns out to use.
 *
 * Relative URLs, anchors and protocol-relative URLs carry no scheme of their
 * own and are kept.
 */
export function isSafeUrl(value: string): boolean {
  const scheme = stripIgnorable(decodeEntities(value)).toLowerCase().match(SCHEME);
  if (!scheme) return true;
  return SAFE_SCHEMES.has(scheme[1] + ":");
}

/**
 * Conservative allowlist scrub for rich-text HTML.
 *
 * Content can originate from an agent, and an agent can be
 * influenced by whatever it read, so treat its HTML as untrusted:
 * drop scripts, inline event handlers and unsafe URL schemes before
 * anything reaches dangerouslySetInnerHTML.
 */
export function sanitizeHtml(input: string): string {
  let out = String(input ?? "");
  out = out.replace(/<\s*(script|style|iframe|object|embed|form)[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  out = out.replace(/<\s*(script|style|iframe|object|embed|form)\b[^>]*\/?>/gi, "");
  // Strip disallowed tags but keep their inner text.
  //
  // The attribute part consumes quoted values whole, so a ">" inside one does
  // not end the tag. Matching `[^>]*` instead ended it at that character and
  // left every following attribute as plain text — which a browser then
  // parsed straight back into the same tag, handlers and all. It meant one
  // angle bracket in an href was enough to walk an onclick past the scrub.
  out = out.replace(/<\/?([a-zA-Z0-9-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g, (match, tag: string, attrs: string) => {
    if (!ALLOWED_TAGS.has(tag.toLowerCase())) return "";
    const cleaned = attrs
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      // The whole attribute goes when its URL is not one we allow — leaving a
      // blanked href behind would keep a link that goes nowhere.
      .replace(
        /\s(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
        (attr, _name, double: string, single: string, bare: string) =>
          isSafeUrl(double ?? single ?? bare ?? "") ? attr : "",
      )
      .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, "");
    return match.startsWith("</") ? `</${tag}>` : `<${tag}${cleaned}>`;
  });
  return out;
}

/* ---------------- prop coercion ---------------- */

function coerceProps(
  type: string,
  raw: Record<string, unknown>,
  warnings: string[],
): Record<string, unknown> {
  const spec = BLOCK_SCHEMA[type];
  const out = defaultsFor(type);
  if (!spec) return { ...out, ...raw };

  for (const [key, value] of Object.entries(raw ?? {})) {
    const p = spec.props[key];
    if (!p) {
      warnings.push(`${type}: ignored unknown prop "${key}"`);
      continue;
    }
    switch (p.kind) {
      case "number": {
        let n = Number(value);
        if (Number.isNaN(n)) {
          warnings.push(`${type}.${key}: "${String(value)}" is not a number — using default`);
          break;
        }
        if (p.min !== undefined) n = Math.max(p.min, n);
        if (p.max !== undefined) n = Math.min(p.max, n);
        out[key] = n;
        break;
      }
      case "enum": {
        const allowed = p.options ?? [];
        const match = allowed.find((o) => String(o) === String(value));
        if (match === undefined) {
          warnings.push(
            `${type}.${key}: "${String(value)}" is not one of ${allowed.join(", ")} — using default`,
          );
          break;
        }
        out[key] = match;
        break;
      }
      case "html":
        out[key] = sanitizeHtml(String(value ?? ""));
        break;
      case "style":
        out[key] = { ...defaultStyle, ...(typeof value === "object" && value ? value : {}) };
        break;
      case "numberArray":
        out[key] = Array.isArray(value) ? value.map((v) => Number(v) || 1) : p.default;
        break;
      case "list": {
        if (!Array.isArray(value)) {
          warnings.push(`${type}.${key}: expected an array of objects — using default`);
          break;
        }
        const fields = p.itemFields ?? {};
        out[key] = value.map((entry) => {
          const src = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
          const item: Record<string, unknown> = {};
          for (const [fieldName, spec] of Object.entries(fields)) {
            const raw = src[fieldName];
            if (raw === undefined) {
              item[fieldName] = spec.default;
            } else if (spec.kind === "number") {
              const n = Number(raw);
              item[fieldName] = Number.isNaN(n) ? spec.default : n;
            } else if (spec.kind === "boolean") {
              // A real boolean passes through; a legacy string ("yes"/"no",
              // from before this field was a checkbox) is read leniently, so
              // trees saved earlier still coerce correctly.
              item[fieldName] =
                typeof raw === "boolean" ? raw : !/^\s*(false|no|0|off|)\s*$/i.test(String(raw));
            } else if (spec.kind === "url") {
              // Same scheme allowlist as a top-level url prop: a hostile href
              // in a list item (e.g. a Links block) falls back to the default.
              const url = String(raw ?? "");
              item[fieldName] = isSafeUrl(url) ? url : String(spec.default ?? "");
            } else {
              item[fieldName] = String(raw);
            }
          }
          for (const extra of Object.keys(src)) {
            if (!fields[extra]) warnings.push(`${type}.${key}: ignored unknown field "${extra}"`);
          }
          return item;
        });
        break;
      }
      case "url": {
        // Same scheme allowlist as rich-text hrefs (isSafeUrl): relative paths
        // and safe schemes pass; javascript:/data: and friends fall back to the
        // default, so a hostile value never reaches an <a href> the server
        // renders. Agent output is untrusted — see sanitizeHtml.
        const url = String(value ?? "");
        out[key] = isSafeUrl(url) ? url : String(p.default ?? "");
        break;
      }
      case "boolean":
        out[key] = Boolean(value);
        break;
      default:
        out[key] = String(value ?? "");
    }
  }
  return out;
}

/* ---------------- compile ---------------- */

/** Simple document tree -> Craft.js serialized nodes. */
export function compile(input: DocNode | DocNode[]): CompileResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodes: CraftNodes = {};

  // A bare list of blocks is wrapped in a Section so the root is always a canvas.
  let root: DocNode = Array.isArray(input)
    ? { type: "Section", children: input }
    : input;

  if (!root || typeof root !== "object" || !root.type) {
    return { nodes: {}, errors: ["Document must be an object with a \"type\", or an array of blocks."], warnings };
  }
  if (!isCanvas(root.type)) {
    warnings.push(`Root "${root.type}" cannot hold children — wrapped it in a Section.`);
    root = { type: "Section", children: [root] };
  }

  const build = (doc: DocNode, id: string, parent: string | null): void => {
    const spec = BLOCK_SCHEMA[doc.type];
    if (!spec) {
      errors.push(`Unknown block type "${doc.type}". Known types: ${Object.keys(BLOCK_SCHEMA).filter((t) => !BLOCK_SCHEMA[t].internal).join(", ")}`);
      return;
    }
    if (spec.internal && parent !== null) {
      errors.push(`"${doc.type}" is structural and cannot be authored directly.`);
      return;
    }

    const props = coerceProps(doc.type, doc.props ?? {}, warnings);

    const node: CraftNode = {
      type: { resolvedName: doc.type },
      isCanvas: isCanvas(doc.type),
      props,
      displayName: displayNameFor(doc.type),
      custom: {},
      hidden: false,
      nodes: [],
      linkedNodes: {},
    };
    if (parent !== null) node.parent = parent;
    nodes[id] = node;

    // Children (only canvases can hold them).
    const children = doc.children ?? [];
    if (children.length > 0 && !node.isCanvas) {
      warnings.push(`${doc.type} cannot contain children — ${children.length} dropped. Use slots or a Section.`);
    } else {
      for (const child of children) {
        const childId = makeId(nodes);
        build(child, childId, id);
        if (nodes[childId]) node.nodes.push(childId);
      }
    }

    // Slots: create the structural canvas node per slot automatically.
    const slotNames = slotsFor(doc.type, props);
    for (const slotName of slotNames) {
      const slotId = makeId(nodes);
      nodes[slotId] = {
        type: { resolvedName: "ColumnDrop" },
        isCanvas: true,
        props: {},
        displayName: displayNameFor("ColumnDrop"),
        custom: {},
        parent: id,
        hidden: false,
        nodes: [],
        linkedNodes: {},
      };
      node.linkedNodes[slotName] = slotId;

      for (const child of doc.slots?.[slotName] ?? []) {
        const childId = makeId(nodes);
        build(child, childId, slotId);
        if (nodes[childId]) nodes[slotId].nodes.push(childId);
      }
    }

    for (const provided of Object.keys(doc.slots ?? {})) {
      if (!slotNames.includes(provided)) {
        warnings.push(
          `${doc.type}: slot "${provided}" does not exist${slotNames.length ? ` (available: ${slotNames.join(", ")})` : ""} — dropped.`,
        );
      }
    }
  };

  build(root, "ROOT", null);
  return { nodes, errors, warnings };
}

/* ---------------- compiled-node validation ---------------- */

/**
 * Checks and cleans an already-compiled node graph.
 *
 * The canvas writes compiled nodes, and so can any API client, so this path
 * carries exactly the same trust as an authored tree — but it used to skip
 * every guard rail except the rich-text scrub. Unknown block types, numbers
 * far outside their range and structural nonsense all went straight into the
 * database.
 *
 * The one that mattered was structural: a node listing an ancestor among its
 * children renders as infinite recursion on the server, so a single write
 * could turn a page into a 500 on every request. That is why the walk below
 * is a real traversal with a visited set rather than a shape check.
 *
 * Props go through the same coercion as the authored path, so numbers are
 * clamped and unknown props dropped in both.
 */
export function compileExisting(input: unknown): CompileResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { nodes: {}, errors: ["Compiled layout must be an object keyed by node id."], warnings };
  }

  const raw = input as Record<string, unknown>;
  const nodes: CraftNodes = {};

  for (const [id, value] of Object.entries(raw)) {
    if (!value || typeof value !== "object") {
      errors.push(`Node "${id}" is not an object.`);
      continue;
    }
    const node = value as Partial<CraftNode> & { type?: unknown };
    const type =
      typeof node.type === "string"
        ? node.type
        : (node.type as { resolvedName?: string } | undefined)?.resolvedName;

    if (!type || !BLOCK_SCHEMA[type]) {
      errors.push(
        `Unknown block type "${String(type)}" on node "${id}". Known types: ${Object.keys(BLOCK_SCHEMA)
          .filter((t) => !BLOCK_SCHEMA[t].internal)
          .join(", ")}`,
      );
      continue;
    }

    nodes[id] = {
      type: { resolvedName: type },
      isCanvas: Boolean(node.isCanvas),
      props: coerceProps(type, (node.props ?? {}) as Record<string, unknown>, warnings),
      displayName: displayNameFor(type),
      custom: (node.custom ?? {}) as Record<string, unknown>,
      hidden: Boolean(node.hidden),
      nodes: Array.isArray(node.nodes) ? node.nodes.map(String) : [],
      linkedNodes: (node.linkedNodes ?? {}) as Record<string, string>,
      ...(node.parent ? { parent: String(node.parent) } : {}),
    };
  }

  if (errors.length) return { nodes: {}, errors, warnings };
  if (!nodes.ROOT) return { nodes: {}, errors: ['Compiled layout has no "ROOT" node.'], warnings };

  // Every child id has to resolve, or the renderer walks into nothing.
  for (const [id, node] of Object.entries(nodes)) {
    for (const child of [...node.nodes, ...Object.values(node.linkedNodes)]) {
      if (!nodes[child]) errors.push(`Node "${id}" references "${child}", which does not exist.`);
    }
  }
  if (errors.length) return { nodes: {}, errors, warnings };

  // A real traversal: the graph has to be a tree. A cycle here is a hang or a
  // stack overflow at render time, and it is not detectable from any single
  // node in isolation.
  const seen = new Set<string>();
  const stack: string[] = ["ROOT"];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) {
      errors.push(`Node "${id}" appears more than once — the layout must be a tree, not a cycle.`);
      return { nodes: {}, errors, warnings };
    }
    seen.add(id);
    stack.push(...nodes[id].nodes, ...Object.values(nodes[id].linkedNodes));
  }

  for (const id of Object.keys(nodes)) {
    if (!seen.has(id)) warnings.push(`Node "${id}" is not reachable from ROOT — dropped.`);
  }

  // Unreachable nodes are dead weight; keeping them would let a document grow
  // without bound through repeated writes.
  const reachable: CraftNodes = {};
  for (const id of seen) reachable[id] = nodes[id];

  return { nodes: reachable, errors, warnings };
}

/* ---------------- decompile ---------------- */

/** Craft.js serialized nodes -> simple document tree. */
export function decompile(nodes: CraftNodes): DocNode | null {
  const rootId = nodes.ROOT ? "ROOT" : Object.keys(nodes).find((id) => !nodes[id].parent);
  if (!rootId || !nodes[rootId]) return null;

  const walk = (id: string): DocNode | null => {
    const node = nodes[id];
    if (!node) return null;
    const type = typeof node.type === "string" ? node.type : node.type?.resolvedName;
    if (!type) return null;

    const doc: DocNode = { type, props: node.props ?? {} };

    const children = (node.nodes ?? []).map(walk).filter(Boolean) as DocNode[];
    if (children.length) doc.children = children;

    const slotEntries = Object.entries(node.linkedNodes ?? {});
    if (slotEntries.length) {
      doc.slots = {};
      for (const [slotName, slotId] of slotEntries) {
        // Unwrap the structural ColumnDrop so agents see plain arrays.
        const slotNode = nodes[slotId];
        const inner = (slotNode?.nodes ?? []).map(walk).filter(Boolean) as DocNode[];
        doc.slots[slotName] = inner;
      }
    }
    return doc;
  };

  return walk(rootId);
}

/** Convenience: validate without persisting. */
export function validate(input: DocNode | DocNode[]): { ok: boolean; errors: string[]; warnings: string[] } {
  const { errors, warnings } = compile(input);
  return { ok: errors.length === 0, errors, warnings };
}
