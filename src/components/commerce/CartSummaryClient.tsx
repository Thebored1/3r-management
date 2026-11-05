"use client";

import { useEffect, useState } from "react";
import { getCart, setQuantity, removeItem, money, onCartChange, type CartView } from "./api";

const PREVIEW_CART: CartView = {
  id: "preview",
  currency: "cad",
  lines: [
    { variantId: "1", productTitle: "Product 1", sku: "SKU-1", label: "Default", unitPrice: 2500, quantity: 2, lineTotal: 5000 },
    { variantId: "2", productTitle: "Product 2", sku: "SKU-2", label: "Default", unitPrice: 4000, quantity: 1, lineTotal: 4000 },
  ],
  subtotal: 9000,
  itemCount: 3,
};

export function CartSummaryClient({
  checkoutHref = "/checkout",
  emptyMessage = "Your cart is empty.",
  preview,
}: {
  checkoutHref?: string;
  emptyMessage?: string;
  preview?: boolean;
}) {
  const [cart, setCart] = useState<CartView | null>(preview ? PREVIEW_CART : null);

  useEffect(() => {
    if (preview) return;
    getCart().then(setCart);
    return onCartChange(setCart);
  }, [preview]);

  if (!cart || cart.lines.length === 0) {
    return <p className="py-10 text-center text-[15px] text-neutral-500">{emptyMessage}</p>;
  }

  const change = async (variant: string, qty: number) => setCart(await setQuantity(variant, qty));
  const remove = async (variant: string) => setCart(await removeItem(variant));

  return (
    <div className="rounded-xl border border-neutral-200 bg-white">
      <div className="divide-y divide-neutral-100">
        {cart.lines.map((l) => (
          <div key={l.variantId} className="flex items-center gap-4 px-5 py-4">
            <div className="flex-1">
              <p className="text-[15px] font-semibold text-neutral-900">{l.productTitle}</p>
              <p className="text-[13px] text-neutral-500">{l.label} · {money(l.unitPrice, cart.currency)}</p>
            </div>
            {!preview && (
              <div className="flex items-center rounded-md border border-neutral-200">
                <button type="button" onClick={() => change(l.variantId, l.quantity - 1)} className="h-8 w-8 text-neutral-600 hover:bg-neutral-50" aria-label="Decrease">−</button>
                <span className="w-8 text-center text-[14px]">{l.quantity}</span>
                <button type="button" onClick={() => change(l.variantId, l.quantity + 1)} className="h-8 w-8 text-neutral-600 hover:bg-neutral-50" aria-label="Increase">+</button>
              </div>
            )}
            {preview && <span className="text-[14px] text-neutral-600">× {l.quantity}</span>}
            <div className="w-20 text-right text-[15px] font-semibold text-neutral-900">{money(l.lineTotal, cart.currency)}</div>
            {!preview && (
              <button type="button" onClick={() => remove(l.variantId)} className="text-[12px] uppercase tracking-wide text-neutral-400 hover:text-red-500" aria-label="Remove">Remove</button>
            )}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-neutral-100 px-5 py-4">
        <span className="text-[15px] text-neutral-600">Subtotal</span>
        <span className="text-[17px] font-semibold text-neutral-900">{money(cart.subtotal, cart.currency)}</span>
      </div>
      <div className="px-5 pb-5">
        <a href={checkoutHref} className="flex h-11 items-center justify-center rounded-md bg-neutral-900 text-[14px] font-semibold text-white hover:bg-neutral-800">
          Checkout
        </a>
      </div>
    </div>
  );
}
