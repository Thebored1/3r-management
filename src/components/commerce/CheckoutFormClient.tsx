"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { checkout } from "./api";

// Checkout island: customer + address → POST /api/commerce/checkout. On success
// with the manual provider it redirects to successHref; a Stripe integration would
// mount Elements with the returned client secret (left to the host to wire).
export function CheckoutFormClient({
  provider = "auto",
  successHref = "/order-confirmation",
  preview,
}: {
  provider?: string;
  successHref?: string;
  preview?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const router = useRouter();
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    line1: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
  });

  function upd(e: React.ChangeEvent<HTMLInputElement>) {
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) return;
    setStatus("loading");
    setError("");
    const result = await checkout({
      customer: { name: form.name, email: form.email, phone: form.phone },
      address: { line1: form.line1, city: form.city, region: form.region, postalCode: form.postalCode, country: form.country },
      provider: provider === "auto" ? undefined : provider,
    });
    if (result?.ok) {
      if (result.clientAction?.provider === "stripe") {
        // Host wires Stripe Elements here with result.clientAction.clientSecret.
        setStatus("idle");
        setError("Card payment requires the Stripe front-end (client secret returned).");
        return;
      }
      router.push(`${successHref}?order=${encodeURIComponent(result.orderNumber ?? "")}`);
    } else {
      setError(result?.error || "Something went wrong. Please try again.");
      setStatus("error");
    }
  }

  const input = "w-full rounded-md border border-neutral-200 px-4 py-2.5 text-[15px] focus:border-neutral-900 focus:outline-none";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <input name="name" value={form.name} onChange={upd} required placeholder="Full name" className={input} />
        <input name="email" type="email" value={form.email} onChange={upd} required placeholder="Email" className={input} />
      </div>
      <input name="phone" value={form.phone} onChange={upd} placeholder="Phone" className={input} />
      <input name="line1" value={form.line1} onChange={upd} required placeholder="Address" className={input} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <input name="city" value={form.city} onChange={upd} required placeholder="City" className={input} />
        <input name="region" value={form.region} onChange={upd} placeholder="Province / State" className={input} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <input name="postalCode" value={form.postalCode} onChange={upd} required placeholder="Postal code" className={input} />
        <input name="country" value={form.country} onChange={upd} required placeholder="Country" className={input} />
      </div>
      {status === "error" && error ? <p className="text-[13px] text-red-500">{error}</p> : null}
      <button type="submit" disabled={status === "loading"} className="flex h-11 items-center justify-center rounded-md bg-neutral-900 text-[14px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-60">
        {status === "loading" ? "Placing order…" : "Place order"}
      </button>
    </form>
  );
}
