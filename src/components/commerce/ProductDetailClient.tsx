"use client";

import { useEffect, useState } from "react";
import { fetchProduct, money, type Product } from "./api";
import { AddButton } from "./AddButton";

const PLACEHOLDER: Product = {
  id: 1,
  title: "Product name",
  slug: "product",
  description: "A short product description goes here.",
  basePrice: 2500,
  images: [],
  variants: [
    { id: 1, sku: "SKU-1", label: "Small", price: 2500, inventory: null, inStock: true },
    { id: 2, sku: "SKU-2", label: "Large", price: 3500, inventory: null, inStock: true },
  ],
};

export function ProductDetailClient({
  slug,
  showDescription = true,
  preview,
}: {
  slug?: string;
  showDescription?: boolean;
  preview?: boolean;
}) {
  const [product, setProduct] = useState<Product | null>(preview ? PLACEHOLDER : null);
  const [variantId, setVariantId] = useState<string>(preview ? "1" : "");

  useEffect(() => {
    if (preview) return;
    const resolved =
      slug === "auto"
        ? document.querySelector("[data-product-slug]")?.getAttribute("data-product-slug") ?? ""
        : slug ?? "";
    if (!resolved) return;
    fetchProduct(resolved).then((p) => {
      setProduct(p);
      if (p?.variants[0]) setVariantId(String(p.variants[0].id));
    });
  }, [slug, preview]);

  if (!product) {
    return <p className="py-10 text-center text-[15px] text-neutral-500">Product not found.</p>;
  }

  const selected = product.variants.find((v) => String(v.id) === variantId) ?? product.variants[0];

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
      <div className="flex h-80 items-center justify-center overflow-hidden rounded-xl bg-neutral-50">
        {product.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.images[0]} alt={product.title} className="max-h-72 max-w-full object-contain" />
        ) : (
          <span className="text-[13px] text-neutral-400">{product.title}</span>
        )}
      </div>
      <div className="flex flex-col">
        <h1 className="text-[26px] font-semibold tracking-tight text-neutral-900">{product.title}</h1>
        <p className="mt-2 text-[20px] font-semibold text-neutral-900">{selected ? money(selected.price) : ""}</p>
        {showDescription && product.description ? (
          <p className="mt-4 text-[15px] leading-relaxed text-neutral-600">{product.description}</p>
        ) : null}

        {product.variants.length > 1 ? (
          <label className="mt-6 block">
            <span className="mb-1 block text-[13px] font-medium text-neutral-700">Option</span>
            <select
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-[14px] focus:border-neutral-900 focus:outline-none"
            >
              {product.variants.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.label || v.sku} — {money(v.price)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="mt-6 max-w-xs">
          <AddButton variantId={selected?.id ?? null} disabled={selected ? !selected.inStock : true} />
        </div>
      </div>
    </div>
  );
}
