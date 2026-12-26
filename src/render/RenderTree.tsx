import type { ReactNode } from "react";
import {
  SectionView, CardView, RowView, IconView, HeadingView, TextView, ButtonView, ImageView, ColumnsView,
  FaqView, FormView, LinkListView,
  ProductGridView, CartSummaryView, CheckoutFormView, ProductDetailView, AddToCartView,

  SpacerView, DividerView,
} from "@/blocks/views";
import { SITE_VIEWS } from "@/blocks/site/views";

// ============================================================
// Server-side renderer for saved editor JSON.
//
// Walks the serialized node tree and renders the same views the
// canvas uses — so the published page ships no editor code at
// all, yet cannot look different from what was designed.
// ============================================================

interface SerializedNode {
  type: string | { resolvedName: string };
  props?: Record<string, unknown>;
  nodes?: string[];
  linkedNodes?: Record<string, string>;
  hidden?: boolean;
}

type SerializedNodes = Record<string, SerializedNode>;

/* eslint-disable @typescript-eslint/no-explicit-any */
export const VIEWS: Record<string, (p: any) => ReactNode> = {
  ...SITE_VIEWS,
  Section: SectionView,
  Card: CardView,
  Icon: IconView,
  Row: RowView,
  Heading: HeadingView,
  Text: TextView,
  Button: ButtonView,
  ImageBlock: ImageView,
  Columns: ColumnsView,
  Spacer: SpacerView,
  Divider: DividerView,
  Faq: FaqView,
  Form: FormView,
  Links: LinkListView,
  ProductGrid: ProductGridView,
  CartSummary: CartSummaryView,
  CheckoutForm: CheckoutFormView,
  ProductDetail: ProductDetailView,
  AddToCart: AddToCartView,
  // Columns' per-column drop zones are structural only.
  ColumnDrop: ({ children }: { children?: ReactNode }) => <>{children}</>,
};

function nodeName(node: SerializedNode): string {
  return typeof node.type === "string" ? node.type : node.type?.resolvedName;
}

function renderNode(id: string, nodes: SerializedNodes, seen: Set<string>): ReactNode {
  const node = nodes[id];
  if (!node || node.hidden) return null;

  // A node reached twice means the graph is not a tree, and following it would
  // recurse until the stack gives out — a 500 on every request for the page
  // rather than a broken block. Writes are validated now (`compileExisting`),
  // so this guards documents saved before that existed, and anything that
  // reaches the database another way.
  if (seen.has(id)) return null;
  const branch = new Set(seen).add(id);

  const View = VIEWS[nodeName(node)];
  if (!View) return null;

  const children = (node.nodes ?? []).map((childId) => renderNode(childId, nodes, branch));

  const slots: Record<string, ReactNode> = {};
  for (const [key, childId] of Object.entries(node.linkedNodes ?? {})) {
    slots[key] = renderNode(childId, nodes, branch);
  }

  return (
    <View key={id} {...(node.props ?? {})} slots={slots}>
      {children.length > 0 ? children : null}
    </View>
  );
}

export function RenderTree({ data }: { data: string }) {
  let nodes: SerializedNodes;
  try {
    nodes = JSON.parse(data) as SerializedNodes;
  } catch {
    return null;
  }

  const rootId = nodes.ROOT ? "ROOT" : Object.keys(nodes)[0];
  if (!rootId) return null;

  return <>{renderNode(rootId, nodes, new Set())}</>;
}
