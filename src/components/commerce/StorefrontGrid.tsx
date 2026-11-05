"use client";

import { useEffect, useState } from "react";
import { fetchProducts, money, type Product } from "./api";
import { AddButton } from "./AddButton";

// Product grid island. In the editor it renders placeholder cards (preview) so the
// canvas shows a real layout without hitting the API; on the published page it
// fetches the live catalogue and each card can add its default variant to the cart.

const PLACEHOLDER: Product[] = [1, 2, 3].map((n) => ({
  id: n,
  title: `Product ${n}`,
  slug: `product-${n}`,
  description: "",
  basePrice: 2500 * n,
  images: [],
  variants: [{ id: n, sku: `SKU-${n}`, label: "Default", price: 2500 * n, inventory: null, inStock: true }],
}));

function cheapest(p: Product) {
  return p.variants.reduce<Product["variants"][number] | undefined>(
    (min, v) => (!min || v.price < min.price ? v : min),
    undefined,
  );
}

export function StorefrontGrid({
  columns = 3,
  heading,
  limit = 12,
  preview,
}: {
  columns?: number;
  heading?: string;
  limit?: number;
  preview?: boolean;
}) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (preview) return;
    fetchProducts().then((p) => setProducts(p.slice(0, limit)));
  }, [preview, limit]);

  const items = preview ? PLACEHOLDER.slice(0, Math.min(limit, 3)) : products;
  const cols = Math.min(4, Math.max(1, columns));
  const gridCols = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[cols];

  return (
    <div>
      {heading ? <h2 className="mb-8 text-[28px] font-semibold tracking-tight text-neutral-900">{heading}</h2> : null}
      {!preview && items.length === 0 ? (
        <p className="py-10 text-center text-[15px] text-neutral-500">No products available.</p>
      ) : (
        <div className={`grid grid-cols-1 gap-6 ${gridCols}`}>
          {items.map((p) => {
            const v = cheapest(p);
            return (
              <article key={p.id} className="flex flex-col rounded-xl border border-neutral-200 bg-white p-4">
                <div className="mb-4 flex h-48 items-center justify-center overflow-hidden rounded-lg bg-neutral-50">
                  {p.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.images[0]} alt={p.title} className="max-h-44 max-w-full object-contain" />
                  ) : (
                    <span className="text-[13px] text-neutral-400">{p.title}</span>
                  )}
                </div>
                <h3 className="text-[16px] font-semibold text-neutral-900">{p.title}</h3>
                <p className="mt-1 text-[15px] text-neutral-600">{v ? money(v.price) : ""}</p>
                <div className="mt-auto">
                  <AddButton variantId={v?.id ?? null} disabled={v ? !v.inStock : true} />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
