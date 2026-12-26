import type { CSSProperties, ReactNode } from "react";
import icons from "@/site/icons.json";
import media from "@/site/media.json";
import { sanitizeHtml } from "@/lib/doc";
import { Accordion, ContactForm, CountUp, Reveal, Tabs, TeamPopup, type ContactField, type TabItem } from "./islands";

// ============================================================
// Views for the 3R design blocks. Pure: they render on the server and in the
// editor canvas. The element structure and class names follow the original
// site, because src/site/site.css is written against them.
//
// `attach` and `edit` are only passed by the editor (./craft.tsx): the first
// makes the block selectable without a wrapper that would break the layout,
// the second swaps a piece of text for one you can type into.
// ============================================================

export type Edit = (path: string, rich?: boolean) => ReactNode;
interface Base {
  styleId?: string;
  classes?: string;
  anchor?: string;
  animation?: string;
  attach?: { ref: (el: HTMLDivElement | null) => void };
  edit?: Edit;
  children?: ReactNode;
  slots?: Record<string, ReactNode>;
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** The outer element every widget block shares. */
function Widget({ p, type, children }: { p: Base; type: string; children?: ReactNode }) {
  const className = cx("elementor-element", p.styleId, p.classes, "elementor-widget", `elementor-widget-${type}`);
  if (p.animation && p.animation !== "none" && !p.edit) {
    return <Reveal animation={p.animation} id={p.anchor || undefined} className={className}>{children}</Reveal>;
  }
  return <div {...p.attach} id={p.anchor || undefined} className={className}>{children}</div>;
}

const ICONS = icons as Record<string, string>;
const PARTS = /^<svg([^>]*)>([\s\S]*)<\/svg>$/;
const attr = (s: string, name: string) => s.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];

/** An icon from src/site/icons.json (our own files, never editor input). */
export function SvgIcon({ name, className }: { name?: string; className?: string }) {
  const m = name ? ICONS[name]?.match(PARTS) : null;
  if (!m) return null;
  const [, a, body] = m;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={cx(attr(a, "class"), className) || undefined} id={attr(a, "id")}
      viewBox={attr(a, "viewBox")} width={attr(a, "width")} height={attr(a, "height")} fill={attr(a, "fill")} x={attr(a, "x")} y={attr(a, "y")}
      dangerouslySetInnerHTML={{ __html: body }} />
  );
}

type Media = { width?: number; height?: number; srcSet?: string; sizes?: string; loading?: string };
const MEDIA = media as Record<string, Media>;

/** An image with the responsive variants the site ships, when it has them. */
export function Img({ src, alt, className }: { src?: string; alt?: string; className?: string }) {
  if (!src) return null;
  const m = MEDIA[src] ?? {};
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt ?? ""} className={className} width={m.width} height={m.height} srcSet={m.srcSet} sizes={m.sizes} loading={m.loading === "lazy" ? "lazy" : undefined} decoding="async" />;
}

/** The map pin is drawn the same on every device, as WordPress did, instead of
 *  using each device's own emoji. */
const pins = (html: string) => html.replaceAll("📍", '<img class="r3-pin" src="/site/pin.svg" alt="📍">');

const rich = (p: Base, path: string, html?: string) => (p.edit ? { children: p.edit(path, true) } : { dangerouslySetInnerHTML: { __html: pins(sanitizeHtml(html ?? "")) } });
const text = (p: Base, path: string, value?: ReactNode) => (p.edit ? p.edit(path) : value);

/* ---------------- containers ---------------- */

export const RPageView = (p: Base) => <div {...p.attach} className="elementor">{p.children}</div>;

export function RBoxView(p: Base & { boxed?: boolean; bgImage?: string; bgImageTablet?: string; bgImageMobile?: string }) {
  const url = (u?: string) => (u ? `url("${u.replace(/["\\\n]/g, "")}")` : undefined);
  const base = url(p.bgImage), tablet = url(p.bgImageTablet) ?? base, mobile = url(p.bgImageMobile) ?? tablet;
  const style = base || tablet || mobile ? ({ "--r3-bg-base": base, "--r3-bg-tablet": tablet, "--r3-bg-mobile": mobile } as CSSProperties) : undefined;
  return (
    <div {...p.attach} id={p.anchor || undefined} className={cx("elementor-element", p.styleId, p.classes)} style={style}>
      {p.boxed ? <div className="e-con-inner">{p.children}</div> : p.children}
    </div>
  );
}

/* ---------------- text ---------------- */

export function RTitleView(p: Base & { html?: string; tag?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" }) {
  const Tag = p.tag ?? "h2";
  return <Widget p={p} type="heading"><Tag className="elementor-heading-title elementor-size-default" {...rich(p, "html", p.html)} /></Widget>;
}

export function RTextView(p: Base & { html?: string }) {
  const className = cx("elementor-element", p.styleId, p.classes, "elementor-widget", "elementor-widget-text-editor");
  return <div {...p.attach} id={p.anchor || undefined} className={className} {...rich(p, "html", p.html)} />;
}

export function RSectionTitleView(p: Base & { text?: string }) {
  return (
    <Widget p={p} type="elementskit-heading">
      <div className="ekit-wid-con"><div className="ekit-heading elementskit-section-title-wraper text_left ekit_heading_tablet- ekit_heading_mobile-">
        <h3 className="ekit-heading--title elementskit-section-title">{text(p, "text", p.text)}</h3>
        <div className="ekit_heading_separetor_wraper ekit_heading_elementskit-border-divider ekit-dotted"><div className="elementskit-border-divider ekit-dotted" /></div>
      </div></div>
    </Widget>
  );
}

export function RCounterView(p: Base & { title?: string; value?: number; prefix?: string; suffix?: string; duration?: number }) {
  return (
    <Widget p={p} type="counter">
      <div className="elementor-counter">
        <div className="elementor-counter-title">{text(p, "title", p.title)}</div>
        <div className="elementor-counter-number-wrapper">
          <span className="elementor-counter-number-prefix">{p.prefix}</span>
          <CountUp value={p.value ?? 0} duration={p.edit ? 0 : p.duration ?? 2000} />
          <span className="elementor-counter-number-suffix">{p.suffix}</span>
        </div>
      </div>
    </Widget>
  );
}

/* ---------------- cards ---------------- */

export function RIconCardView(p: Base & { icon?: string; title?: string; titleTag?: "h2" | "h3" | "h4" | "h5" | "h6"; description?: string; href?: string }) {
  const Tag = p.titleTag ?? "h3";
  return (
    <Widget p={p} type="icon-box">
      <div className="elementor-icon-box-wrapper">
        {p.icon && (
          <div className="elementor-icon-box-icon">
            {p.href ? <a href={p.href} className="elementor-icon" tabIndex={-1} aria-hidden="true"><SvgIcon name={p.icon} /></a> : <span className="elementor-icon"><SvgIcon name={p.icon} /></span>}
          </div>
        )}
        <div className="elementor-icon-box-content">
          {p.title && <Tag className="elementor-icon-box-title">{p.href ? <a href={p.href} {...rich(p, "title", p.title)} /> : <span {...rich(p, "title", p.title)} />}</Tag>}
          {p.description && <p className="elementor-icon-box-description" {...rich(p, "description", p.description)} />}
        </div>
      </div>
    </Widget>
  );
}

export function RFeatureView(p: Base & { icon?: string; title?: string; description?: string }) {
  return (
    <Widget p={p} type="elementskit-icon-box">
      <div className="ekit-wid-con">
        <div className="elementskit-infobox text-left icon-lef-right-aligin elementor-animation- media">
          <div className="elementskit-box-header elementor-animation-"><div className="elementskit-info-box-icon text-center"><SvgIcon name={p.icon} className="elementkit-infobox-icon" /></div></div>
          <div className="box-body">
            <h4 className="elementskit-info-box-title">{text(p, "title", p.title)}</h4>
            <p>{text(p, "description", p.description)}</p>
          </div>
        </div>
      </div>
    </Widget>
  );
}

export function RPictureView(p: Base & { src?: string; alt?: string; size?: string; href?: string }) {
  const img = <Img src={p.src} alt={p.alt} className={`attachment-${p.size}`} />;
  return <Widget p={p} type="image">{p.href ? <a href={p.href}>{img}</a> : img}</Widget>;
}

export function RPictureCardView(p: Base & { src?: string; alt?: string; title?: string; description?: string; href?: string }) {
  const img = <Img src={p.src} alt={p.alt} className="attachment-full" />;
  return (
    <Widget p={p} type="image-box">
      <div className="elementor-image-box-wrapper">
        {p.src && <figure className="elementor-image-box-img">{p.href ? <a href={p.href}>{img}</a> : img}</figure>}
        {(p.title || p.description) && (
          <div className="elementor-image-box-content">
            {p.title && <h3 className="elementor-image-box-title">{text(p, "title", p.title)}</h3>}
            {p.description && <p className="elementor-image-box-description">{text(p, "description", p.description)}</p>}
          </div>
        )}
      </div>
    </Widget>
  );
}

export function RTeamView(p: Base & { photo?: string; photoAlt?: string; name?: string; role?: string; bio?: string }) {
  const photo = <Img src={p.photo} alt={p.photoAlt} className="attachment-large" />;
  const header = <div className="profile-header ekit-team-img ekit-img-overlay ekit-team-img-block">{photo}</div>;
  return (
    <Widget p={p} type="elementskit-team">
      <div className="elementor-widget-container"><div className="ekit-wid-con"><div className="profile-card elementor-animation- text-center ekit-team-style-default">
        {p.edit ? (
          <>
            {header}
            <div className="profile-body"><h2 className="profile-title">{p.edit("name")}</h2><p className="profile-designation">{p.edit("role")}</p></div>
          </>
        ) : (
          <TeamPopup name={p.name ?? ""} role={p.role ?? ""} trigger={header} close={<SvgIcon name="times" />}>
            <div className="modal-body">
              <div className="ekit-team-modal-img">{photo}</div>
              <div className="ekit-team-modal-info has-img">
                <h2 className="ekit-team-modal-title">{p.name}</h2>
                <p className="ekit-team-modal-position">{p.role}</p>
                <div className="ekit-team-modal-content">{p.bio}</div>
              </div>
            </div>
          </TeamPopup>
        )}
      </div></div></div>
    </Widget>
  );
}

/* ---------------- links and lists ---------------- */

export function RButtonView(p: Base & { text?: string; href?: string; newTab?: boolean; icon?: string }) {
  return (
    <Widget p={p} type="button">
      <a className={cx("elementor-button", Boolean(p.href) && "elementor-button-link", "elementor-size-sm elementor-animation-grow")} href={p.href || undefined} {...(p.newTab ? { target: "_blank", rel: "noreferrer" } : {})}>
        <span className="elementor-button-content-wrapper">
          {p.icon && <span className="elementor-button-icon"><SvgIcon name={p.icon} /></span>}
          <span className="elementor-button-text">{text(p, "text", p.text)}</span>
        </span>
      </a>
    </Widget>
  );
}

export function RBulletsView(p: Base & { icon?: string; items?: { text: string; href: string }[] }) {
  return (
    <Widget p={p} type="icon-list">
      <ul className="elementor-icon-list-items">
        {(p.items ?? []).map((it, i) => {
          const body = (
            <>
              {p.icon && <span className="elementor-icon-list-icon"><SvgIcon name={p.icon} /></span>}
              <span className="elementor-icon-list-text">{text(p, `items.${i}.text`, it.text)}</span>
            </>
          );
          return <li key={i} className="elementor-icon-list-item">{it.href ? <a href={it.href}>{body}</a> : body}</li>;
        })}
      </ul>
    </Widget>
  );
}

/* ---------------- sections with their own layout ---------------- */

export function RAccordionView(p: Base & { items?: { question: string; answer: string; styleIds?: string }[] }) {
  const items = p.items ?? [];
  const fallback = items.find((i) => i.styleIds)?.styleIds ?? "";
  return (
    <Widget p={p} type="n-accordion">
      <Accordion minus={<SvgIcon name="minus" />} plus={<SvgIcon name="plus" />}
        items={items.map((i) => ({ question: i.question, answer: i.answer, styles: (i.styleIds || fallback).split(" ").map((s) => (s === "-" ? "" : s)) }))} />
    </Widget>
  );
}

export function RTabsView(p: Base & { items?: TabItem[] }) {
  const items = p.items ?? [];
  return <Widget p={p} type="n-tabs"><Tabs items={items} panes={items.map((_, i) => p.slots?.[`tab-${i}`] ?? null)} /></Widget>;
}

export function RRoadmapView(p: Base & { items?: { stage: string; status: string; title: string; text: string }[] }) {
  return (
    <Widget p={p} type="html">
      <section className="timeline-section"><div className="timeline">
        <div className="timeline-line"><span className="line-active" /><span className="line-development" /></div>
        {(p.items ?? []).map((it, i) => (
          <article key={i} className={cx("timeline-item", it.stage)}>
            <div className="timeline-dot" />
            <div className="timeline-content">
              <span className="timeline-status">{text(p, `items.${i}.status`, it.status)}</span>
              <h3>{text(p, `items.${i}.title`, it.title)}</h3>
              <p>{text(p, `items.${i}.text`, it.text)}</p>
            </div>
          </article>
        ))}
      </div></section>
    </Widget>
  );
}

export function RJourneyView(p: Base & { items?: { image: string; imageAlt: string; year: string; label: string; title: string; text: string; tags: string }[] }) {
  return (
    <Widget p={p} type="html">
      <div className="proper-timeline"><div className="pt-track">
        {(p.items ?? []).map((it, i) => {
          const tags = it.tags.split("|").map((t) => t.trim()).filter(Boolean);
          return (
            <div key={i} className="pt-item">
              <div className="pt-image"><Img src={it.image} alt={it.imageAlt} /></div>
              <div className="pt-timeline"><span className="pt-dot" /><span className="pt-year">{text(p, `items.${i}.year`, it.year)}</span></div>
              <div className="pt-content">
                <span className="pt-label">{text(p, `items.${i}.label`, it.label)}</span>
                <h3>{text(p, `items.${i}.title`, it.title)}</h3>
                <p>{text(p, `items.${i}.text`, it.text)}</p>
                {tags.length > 0 && <div className="pt-tags">{tags.map((t, j) => <span key={j}>{t}</span>)}</div>}
              </div>
            </div>
          );
        })}
      </div></div>
    </Widget>
  );
}

export function RMapView(p: Base & { address?: string; zoom?: number }) {
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(p.address ?? "")}&t=m&z=${p.zoom ?? 12}&output=embed&iwloc=near`;
  return <Widget p={p} type="google_maps"><div className="elementor-custom-embed"><iframe loading="lazy" src={src} title={p.address} aria-label={p.address} /></div></Widget>;
}

export function RContactFormView(p: Base & { heading?: string; submitLabel?: string; successMessage?: string; fields?: ContactField[] }) {
  return (
    <Widget p={p} type="shortcode"><div className="elementor-shortcode">
      <ContactForm heading={text(p, "heading", p.heading)} submitLabel={p.submitLabel ?? "Send"} successMessage={p.successMessage ?? ""} fields={p.fields ?? []} preview={Boolean(p.edit)} />
    </div></Widget>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const SITE_VIEWS: Record<string, (p: any) => ReactNode> = {
  RPage: RPageView, RBox: RBoxView, RTitle: RTitleView, RText: RTextView, RIconCard: RIconCardView, RPicture: RPictureView,
  RPictureCard: RPictureCardView, RButton: RButtonView, RCounter: RCounterView, RBullets: RBulletsView, RFeature: RFeatureView,
  RSectionTitle: RSectionTitleView, RTeam: RTeamView, RAccordion: RAccordionView, RTabs: RTabsView, RRoadmap: RRoadmapView,
  RJourney: RJourneyView, RMap: RMapView, RContactForm: RContactFormView,
};
