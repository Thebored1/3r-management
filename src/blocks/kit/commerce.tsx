"use client";

// Editor wrappers for the storefront blocks. Each renders its view in preview
// mode on the canvas (placeholder data, no live fetch or real submit) and exposes
// a settings panel. The published page renders the same views via RenderTree.

import { BlockShell, useBlockProps } from "./shell";
import { Group, TextInput, NumberSlider, Segmented } from "@/editor/controls";
import { defaultsFor } from "../manifest";
import { ProductGridView, CartSummaryView, CheckoutFormView, ProductDetailView, AddToCartView } from "../views";
import type { BlockStyle } from "../style";

/* ---------------- ProductGrid ---------------- */

interface ProductGridBlockProps {
  style?: BlockStyle;
  heading?: string;
  columns?: number;
  limit?: number;
}

export function ProductGrid(props: ProductGridBlockProps) {
  return (
    <BlockShell label="Products">
      <ProductGridView {...props} preview />
    </BlockShell>
  );
}

function ProductGridSettings() {
  const { props, set } = useBlockProps<ProductGridBlockProps>();
  return (
    <Group title="Products">
      <TextInput label="Heading" value={props.heading ?? ""} placeholder="Optional" onChange={(v) => set({ heading: v })} />
      <NumberSlider label="Columns" value={props.columns ?? 3} min={1} max={4} suffix="" onChange={(v) => set({ columns: v })} />
      <NumberSlider label="Max products" value={props.limit ?? 12} min={1} max={100} suffix="" onChange={(v) => set({ limit: v })} />
    </Group>
  );
}

ProductGrid.craft = {
  displayName: "Products",
  props: defaultsFor("ProductGrid"),
  related: { settings: ProductGridSettings },
};

/* ---------------- CartSummary ---------------- */

interface CartSummaryBlockProps {
  style?: BlockStyle;
  checkoutHref?: string;
  emptyMessage?: string;
}

export function CartSummary(props: CartSummaryBlockProps) {
  return (
    <BlockShell label="Cart">
      <CartSummaryView {...props} preview />
    </BlockShell>
  );
}

function CartSummarySettings() {
  const { props, set } = useBlockProps<CartSummaryBlockProps>();
  return (
    <Group title="Cart">
      <TextInput label="Checkout link" value={props.checkoutHref ?? "/checkout"} placeholder="/checkout" onChange={(v) => set({ checkoutHref: v })} />
      <TextInput label="Empty message" value={props.emptyMessage ?? ""} placeholder="Your cart is empty." onChange={(v) => set({ emptyMessage: v })} />
    </Group>
  );
}

CartSummary.craft = {
  displayName: "Cart",
  props: defaultsFor("CartSummary"),
  related: { settings: CartSummarySettings },
};

/* ---------------- CheckoutForm ---------------- */

interface CheckoutFormBlockProps {
  style?: BlockStyle;
  provider?: string;
  successHref?: string;
}

export function CheckoutForm(props: CheckoutFormBlockProps) {
  return (
    <BlockShell label="Checkout">
      <CheckoutFormView {...props} preview />
    </BlockShell>
  );
}

function CheckoutFormSettings() {
  const { props, set } = useBlockProps<CheckoutFormBlockProps>();
  return (
    <Group title="Checkout">
      <Segmented
        label="Provider"
        value={props.provider ?? "auto"}
        onChange={(v) => set({ provider: v })}
        options={[
          { label: "Auto", value: "auto" },
          { label: "Manual", value: "manual" },
          { label: "Stripe", value: "stripe" },
        ]}
      />
      <TextInput label="Success link" value={props.successHref ?? "/order-confirmation"} placeholder="/order-confirmation" onChange={(v) => set({ successHref: v })} />
    </Group>
  );
}

CheckoutForm.craft = {
  displayName: "Checkout",
  props: defaultsFor("CheckoutForm"),
  related: { settings: CheckoutFormSettings },
};

/* ---------------- ProductDetail ---------------- */

interface ProductDetailBlockProps {
  style?: BlockStyle;
  slug?: string;
  showDescription?: boolean;
}

export function ProductDetail(props: ProductDetailBlockProps) {
  return (
    <BlockShell label="Product">
      <ProductDetailView {...props} preview />
    </BlockShell>
  );
}

function ProductDetailSettings() {
  const { props, set } = useBlockProps<ProductDetailBlockProps>();
  return (
    <Group title="Product">
      <TextInput label="Slug" value={props.slug ?? ""} placeholder='slug or "auto"' onChange={(v) => set({ slug: v })} />
      <label className="mt-1 flex items-center gap-2 text-[13px] text-neutral-700">
        <input
          type="checkbox"
          checked={props.showDescription !== false}
          onChange={(e) => set({ showDescription: e.target.checked })}
          className="h-4 w-4 accent-indigo-600"
        />
        Show description
      </label>
    </Group>
  );
}

ProductDetail.craft = {
  displayName: "Product",
  props: defaultsFor("ProductDetail"),
  related: { settings: ProductDetailSettings },
};

/* ---------------- AddToCart ---------------- */

interface AddToCartBlockProps {
  style?: BlockStyle;
  variantId?: string;
  label?: string;
}

export function AddToCart(props: AddToCartBlockProps) {
  return (
    <BlockShell label="Add to cart">
      <AddToCartView {...props} />
    </BlockShell>
  );
}

function AddToCartSettings() {
  const { props, set } = useBlockProps<AddToCartBlockProps>();
  return (
    <Group title="Add to cart">
      <TextInput label="Variant id" value={props.variantId ?? ""} placeholder="product-variant id" onChange={(v) => set({ variantId: v })} />
      <TextInput label="Label" value={props.label ?? "Add to cart"} onChange={(v) => set({ label: v })} />
    </Group>
  );
}

AddToCart.craft = {
  displayName: "Add to cart",
  props: defaultsFor("AddToCart"),
  related: { settings: AddToCartSettings },
};
