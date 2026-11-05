"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowUpRight, ChevronDown } from "lucide-react";
import type { Globals, NavItem } from "@/lib/globals";

// ============================================================
// Site header.
//
// "inline"  — links in the bar, collapsing to a hamburger on
//             narrow screens. An item with children opens a
//             dropdown on hover or keyboard focus.
// "minimal" — logo, CTA and hamburger at every width, so the
//             bar stays out of the way of a full-bleed hero.
//
// The link matching the current path is highlighted. A parent
// counts as current when the page is one of its children, so a
// section stays lit while you are inside it.
// ============================================================

/**
 * Whether a nav href points at the page being viewed. Exact for the home
 * link — otherwise "/" would match everything — and a prefix match for the
 * rest, so /services is current on /services/design too.
 */
function useIsActive() {
  const pathname = usePathname();
  return (href: string): boolean => {
    if (!href.startsWith("/")) return false; // external / anchor links are never "current"
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };
}

export default function SiteHeader({ site, header }: Pick<Globals, "site" | "header">) {
  const [open, setOpen] = useState(false);
  const minimal = header.menuStyle === "minimal";
  const overlay = header.overlay;
  const caps = header.linkStyle === "caps";
  const isActive = useIsActive();

  // A parent is current when it, or any of its children, matches the path.
  const branchActive = (item: NavItem) =>
    isActive(item.href) || (item.children ?? []).some((c) => isActive(c.href));

  const linkClass = (active: boolean) =>
    caps
      ? `rounded-lg px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.1em] transition-opacity hover:opacity-100 ${active ? "opacity-100" : "opacity-70"}`
      : `rounded-lg px-3 py-1.5 text-[14px] transition-opacity hover:opacity-100 ${active ? "opacity-100" : "opacity-70"}`;

  return (
    <header
      className={
        overlay
          ? "fixed inset-x-0 top-0 z-50"
          : header.sticky
            ? "sticky top-0 z-50 backdrop-blur"
            : "relative z-50"
      }
      style={{
        // In overlay mode the bar is transparent and borderless so the
        // hero image runs to the very top of the viewport behind it.
        background: overlay ? "transparent" : header.background,
        color: header.textColor,
        borderBottom: overlay ? "none" : `1px solid ${header.borderColor}`,
      }}
    >
      <div
        className={`mx-auto flex max-w-[1408px] items-center justify-between gap-4 px-6 sm:px-12 md:px-16 ${
          overlay ? "py-7" : "py-4"
        }`}
      >
        <Link href="/" className="shrink-0 text-[15px] font-semibold tracking-tight transition-opacity hover:opacity-90">
          {header.logoImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={header.logoImage} alt={site.name} className="h-7 w-auto sm:h-8" />
          ) : (
            site.name
          )}
        </Link>

        <div className="flex items-center gap-2">
          {!minimal && (
            <nav className="hidden items-center gap-1 lg:flex">
              {header.items.map((item, i) => {
                const active = branchActive(item);
                const kids = item.children ?? [];

                if (kids.length === 0) {
                  return (
                    <Link
                      key={`${item.href}-${i}`}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={linkClass(active)}
                    >
                      {item.label}
                    </Link>
                  );
                }

                // Dropdown. Opens on hover and on keyboard focus anywhere in
                // the group, so it is reachable without a mouse.
                return (
                  <div key={`${item.href}-${i}`} className="group relative">
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex items-center gap-1 ${linkClass(active)}`}
                    >
                      {item.label}
                      <ChevronDown size={13} className="opacity-60" />
                    </Link>
                    <div className="pointer-events-none absolute left-0 top-full min-w-[200px] pt-2 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                      <div
                        className="overflow-hidden rounded-2xl border p-2 shadow-2xl backdrop-blur-2xl"
                        style={{ background: header.background, borderColor: header.borderColor }}
                      >
                        {kids.map((child, j) => (
                          <Link
                            key={`${child.href}-${j}`}
                            href={child.href}
                            aria-current={isActive(child.href) ? "page" : undefined}
                            className={`block rounded-lg px-3 py-2 text-[14px] transition-opacity hover:opacity-100 ${isActive(child.href) ? "opacity-100" : "opacity-80"}`}
                          >
                            {child.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </nav>
          )}

          {header.cta && (
            <Link
              href={header.cta.href}
              className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[12px] font-semibold uppercase tracking-[0.12em] transition-opacity hover:opacity-90"
              style={{ background: header.cta.bgColor, color: header.cta.textColor }}
            >
              {header.cta.label}
              <ArrowUpRight size={14} />
            </Link>
          )}

          {header.items.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className={`rounded-full border p-2.5 transition-colors hover:bg-white/10 ${minimal ? "" : "lg:hidden"}`}
              style={{ borderColor: header.borderColor }}
            >
              {open ? <X size={17} /> : <Menu size={17} />}
            </button>
          )}
        </div>
      </div>

      {open && header.items.length > 0 && (
        <div className="absolute right-6 top-full w-[320px] sm:right-12 md:right-16">
          <div
            className="mt-2 overflow-hidden rounded-2xl border p-2 shadow-2xl backdrop-blur-2xl"
            style={{ background: header.background, borderColor: header.borderColor }}
          >
            <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] opacity-40">
              Menu
            </div>
            <div className="flex flex-col">
              {header.items.map((item, i) => {
                const kids = item.children ?? [];
                return (
                  <div key={`${item.href}-panel-${i}`}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      className={`rounded-lg px-3 py-2.5 text-[14px] transition-opacity hover:opacity-100 ${branchActive(item) ? "opacity-100" : "opacity-80"}`}
                    >
                      {item.label}
                    </Link>
                    {/* Children indented under their parent rather than a
                        second-level popout, which does not work on touch. */}
                    {kids.map((child, j) => (
                      <Link
                        key={`${child.href}-panel-${j}`}
                        href={child.href}
                        onClick={() => setOpen(false)}
                        aria-current={isActive(child.href) ? "page" : undefined}
                        className={`block rounded-lg py-2 pl-6 pr-3 text-[13px] transition-opacity hover:opacity-100 ${isActive(child.href) ? "opacity-100" : "opacity-70"}`}
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
