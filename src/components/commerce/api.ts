"use client";

// Client data layer for the storefront blocks. Talks to the commerce endpoints
// (/api/commerce/*). A tiny event bus keeps a header cart badge and the cart
// summary in sync after a change. Kept framework-light — plain fetch, no deps.

export interface Variant {
  id: string | number;
  sku: string;
  label: string;
  price: number; // cents
  inventory: number | null;
  inStock: boolean;
}
export interface Product {
  id: string | number;
  title: string;
  slug: string;
  description: string;
  basePrice: number | null;
  images: string[];
  variants: Variant[];
}

export interface CartLine {
  variantId: string;
  productTitle: string;
  sku: string;
  label: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}
export interface CartView {
  id: string;
  currency: string;
  lines: CartLine[];
  subtotal: number;
  itemCount: number;
}

export function money(cents: number, currency = "cad"): string {
  try {
    return new Intl.NumberFormat("en-CA", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

/* ---------------- catalogue ---------------- */

export async function fetchProducts(): Promise<Product[]> {
  const res = await fetch("/api/commerce/products", { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  return (data?.products ?? []) as Product[];
}

export async function fetchProduct(slug: string): Promise<Product | null> {
  const res = await fetch(`/api/commerce/products/${encodeURIComponent(slug)}`, { credentials: "same-origin" });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return (data?.product ?? null) as Product | null;
}

/* ---------------- cart ---------------- */

const listeners = new Set<(cart: CartView | null) => void>();
export function onCartChange(fn: (cart: CartView | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function broadcast(cart: CartView | null) {
  listeners.forEach((fn) => fn(cart));
}

async function cartCall(method: "GET" | "POST", body?: unknown): Promise<CartView | null> {
  const res = await fetch("/api/commerce/cart", {
    method,
    credentials: "same-origin",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  const cart = (data?.cart ?? null) as CartView | null;
  broadcast(cart);
  return cart;
}

export const getCart = () => cartCall("GET");
export const addToCart = (variant: string | number, quantity = 1) =>
  cartCall("POST", { op: "add", variant, quantity });
export const setQuantity = (variant: string | number, quantity: number) =>
  cartCall("POST", { op: "set", variant, quantity });
export const removeItem = (variant: string | number) => cartCall("POST", { op: "remove", variant });

/* ---------------- checkout ---------------- */

export interface CheckoutBody {
  customer: { name: string; email: string; phone?: string };
  address?: Record<string, string>;
  provider?: string;
  notes?: string;
}
export async function checkout(body: CheckoutBody) {
  const res = await fetch("/api/commerce/checkout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}
