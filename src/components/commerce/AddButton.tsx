"use client";

import { useState } from "react";
import { addToCart } from "./api";

// Shared add-to-cart button used by StorefrontGrid, ProductDetail and the
// standalone AddToCart block. Disabled/sold-out state when no variant.
export function AddButton({
  variantId,
  disabled,
  label = "Add to cart",
  className,
}: {
  variantId: string | number | null;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "added">("idle");

  if (disabled || variantId == null) {
    return (
      <div className="flex h-10 w-full items-center justify-center rounded-md bg-neutral-200 text-[13px] font-semibold text-neutral-500">
        Sold out
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={async () => {
        setState("loading");
        try {
          await addToCart(variantId, 1);
          setState("added");
          setTimeout(() => setState("idle"), 1500);
        } catch {
          setState("idle");
        }
      }}
      disabled={state === "loading"}
      className={
        className ??
        "flex h-10 w-full items-center justify-center rounded-md bg-neutral-900 text-[13px] font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-60"
      }
    >
      {state === "added" ? "Added ✓" : state === "loading" ? "Adding…" : label}
    </button>
  );
}
