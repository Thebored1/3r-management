import Link from "next/link";
import type { Metadata } from "next";

// ============================================================
// 404 for the public site.
//
// Inside the (site) group on purpose, so a missing page keeps
// the header, footer and styling instead of dropping to Next's
// bare default — a 404 that looks like the site is one a visitor
// can navigate out of.
//
// The status code is Next's to send; notFound() has already set
// 404 by the time this renders. What matters here is that it is
// not indexable: a soft 404 carrying the site's default title
// and description is a page search engines will happily list.
// ============================================================

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 text-center">
      <div className="max-w-md">
        <p className="text-[13px] font-semibold uppercase tracking-wider text-neutral-400">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page does not exist</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-neutral-500">
          It may have been moved, or the address may be wrong.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-neutral-900 px-6 py-3 text-[14px] font-semibold text-white hover:bg-neutral-800"
        >
          Back to the home page
        </Link>
      </div>
    </div>
  );
}
