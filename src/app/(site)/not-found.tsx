import type { Metadata } from "next";

// 404 for the public site, inside the (site) group so a missing page keeps the
// header and footer. Same wording and layout as the original. notFound() has
// already set the status; it must not be indexed as a real page.

export const metadata: Metadata = {
  title: "Page not found – 3R Management",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="r3-plain-page">
      <p>It looks like nothing was found at this location.</p>
    </div>
  );
}
