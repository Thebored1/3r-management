import { Fragment, type ReactNode } from "react";
import chrome from "./chrome.json";
import { SITE_VIEWS, SvgIcon } from "@/blocks/site/views";
import { NavToggle, OffCanvasPanel } from "@/blocks/site/islands";

// ============================================================
// The site's header and footer. Their layout is fixed (chrome.json); the menu,
// button and footer links come from Site Settings, so editors can change them.
// ============================================================

interface Doc { type: string; props?: Record<string, unknown>; children?: Doc[] }
type LinkItem = { label: string; href: string; children?: LinkItem[] };
export interface FooterColumn { title: string; links: LinkItem[] }

const widget = (p: Record<string, unknown>, type: string) => ["elementor-element", p.styleId, p.classes, "elementor-widget", `elementor-widget-${type}`].filter(Boolean).join(" ");

/** Active-page state is left off, as on the original site. */
const CHROME_VIEWS: Record<string, (p: never) => ReactNode> = {
  NavMenu: (p: { items: LinkItem[] } & Record<string, unknown>) => (
    <div className={widget(p, "ekit-nav-menu")}><div className="elementor-widget-container">
      <NavToggle label="Main Menu">
        <ul className="elementskit-navbar-nav elementskit-menu-po-center submenu-click-on-icon">
          {p.items.map((i) => <li key={i.href + i.label} className="menu-item nav-item elementskit-mobile-builder-content"><a href={i.href} className="ekit-menu-nav-link">{i.label}</a><SubMenu items={i.children} /></li>)}
        </ul>
      </NavToggle>
    </div></div>
  ),
  OffCanvas: (p: { openIcon: string; closeIcon: string; children?: ReactNode } & Record<string, unknown>) => (
    <div className={widget(p, "elementskit-header-offcanvas")}>
      <OffCanvasPanel openIcon={<SvgIcon name={p.openIcon} />} closeIcon={<SvgIcon name={p.closeIcon} />}>{p.children}</OffCanvasPanel>
    </div>
  ),
  PageList: (p: { items: (LinkItem & { key?: string })[] } & Record<string, unknown>) => (
    <div className={widget(p, "elementskit-page-list")}><div className="elementor-widget-container">
      <div className="ekit-wid-con"><div className="elementor-icon-list-itemsfg">
        {p.items.map((i) => (
          <div key={i.href + i.label} className="elementor-icon-list-item">
            <a className={`${i.key ? `elementor-repeater-item-${i.key} ` : ""}ekit_badge_left`} href={i.href}>
              <div className="ekit_page_list_content"><span className="elementor-icon-list-text"><span className="ekit_page_list_title_title">{i.label}</span></span></div>
            </a>
            <SubMenu items={i.children} />
          </div>
        ))}
      </div></div>
    </div></div>
  ),
  SocialLinks: (p: { items: (LinkItem & { key: string; cls: string; icon: string })[] } & Record<string, unknown>) => (
    <div className={widget(p, "elementskit-social-media")}><div className="elementor-widget-container">
      <div className="ekit-wid-con"><ul className="ekit_social_media">
        {/* The spaces matter: the icons sit inline, as on the original. */}
        {p.items.map((i) => <Fragment key={i.key}><li className={`elementor-repeater-item-${i.key}`}><a href={i.href} aria-label={i.label} className={i.cls}><SvgIcon name={i.icon} /></a></li>{" "}</Fragment>)}
      </ul></div>
    </div></div>
  ),
};

/** Links under a menu item: a panel on hover on desktop, listed below it elsewhere. */
function SubMenu({ items }: { items?: LinkItem[] }) {
  return items?.length ? <ul className="r3-submenu">{items.map((c) => <li key={c.href + c.label}><a href={c.href}>{c.label}</a></li>)}</ul> : null;
}

type Patch = (doc: Doc) => Doc;
const withLogo = (d: Doc, logo?: string): Doc => (logo && (d.type === "RPicture" || d.type === "RPictureCard") && d.props?.href === "/" ? { ...d, props: { ...d.props, src: logo } } : d);

function draw(doc: Doc, key: number, patch: Patch): ReactNode {
  const d = patch(doc);
  const View = (SITE_VIEWS[d.type] ?? CHROME_VIEWS[d.type]) as (p: Record<string, unknown>) => ReactNode;
  return <View key={key} {...d.props}>{d.children?.map((c, i) => draw(c, i, patch))}</View>;
}

export function SiteHeader({ menu, cta, logo }: { menu: LinkItem[]; cta: LinkItem | null; logo?: string }) {
  const patch: Patch = (raw) => {
    const d = withLogo(raw, logo);
    if (d.type === "NavMenu" && menu.length) return { ...d, props: { ...d.props, items: menu } };
    if (d.type === "PageList" && menu.length) {
      const keys = (d.props?.items as { key: string }[]).map((i) => i.key);
      return { ...d, props: { ...d.props, items: menu.map((m, i) => ({ ...m, key: keys[Math.min(i, keys.length - 1)] })) } };
    }
    if (d.type === "RButton" && cta?.label) return { ...d, props: { ...d.props, text: cta.label, href: cta.href } };
    return d;
  };
  return <header className="elementor">{(chrome.header as Doc[]).map((d, i) => draw(d, i, patch))}</header>;
}

export function SiteFooter({ columns, text, logo }: { columns: FooterColumn[]; text: string; logo?: string }) {
  let title = 0, list = -1; // the first list is the contact block, then one per column
  const patch: Patch = (raw) => {
    const d = withLogo(raw, logo);
    if (d.type === "RTitle" && columns[title]) return { ...d, props: { ...d.props, html: escapeHtml(columns[title++].title) } };
    if (d.type === "RBullets") {
      const col = columns[list++];
      return col ? { ...d, props: { ...d.props, items: col.links.map((l) => ({ text: l.label, href: l.href })) } } : d;
    }
    if (text && d.type === "RText" && String(d.props?.html).includes("©")) return { ...d, props: { ...d.props, html: escapeHtml(text) } };
    return d;
  };
  return <footer className="elementor">{(chrome.footer as Doc[]).map((d, i) => draw(d, i, patch))}</footer>;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
