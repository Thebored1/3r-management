"use client";

// The interactive parts of the 3R blocks. Each reproduces the timing and
// state changes of the original site's scripts.

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FORM_HONEYPOT, isEmail } from "@/lib/forms";

function onVisible(el: Element, run: () => void) {
  const seen = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { seen.disconnect(); run(); }
  });
  seen.observe(el);
  return () => seen.disconnect();
}

/** Hidden until scrolled into view, then plays its entrance animation. */
export function Reveal({ animation, className, id, children }: { animation: string; className: string; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => (ref.current ? onVisible(ref.current, () => setShown(true)) : undefined), []);
  return <div ref={ref} id={id} className={`${className} ${shown ? `animated ${animation}` : "elementor-invisible"}`}>{children}</div>;
}

const grouped = (n: number) => Math.trunc(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function CountUp({ value, duration }: { value: number; duration: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    let frame = 0;
    const stop = ref.current ? onVisible(ref.current, () => {
      const start = performance.now();
      const tick = (t: number) => {
        const p = duration > 0 ? Math.min(1, Math.max(0, (t - start) / duration)) : 1;
        setNow(value * (0.5 - Math.cos(p * Math.PI) / 2));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }) : undefined;
    return () => { stop?.(); cancelAnimationFrame(frame); };
  }, [value, duration]);
  return <span ref={ref} className="elementor-counter-number">{grouped(now)}</span>;
}

export interface QaItem { question: string; answer: string; styles: string[] }

export function Accordion({ items, minus, plus }: { items: QaItem[]; minus: ReactNode; plus: ReactNode }) {
  const base = useId();
  const refs = useRef<(HTMLDetailsElement | null)[]>([]);
  const running = useRef<(Animation | undefined)[]>([]);
  const [open, setOpen] = useState(0);

  // <details> snaps open and shut; the original eases its height over 400ms.
  const slide = (i: number, show: boolean) => {
    const el = refs.current[i];
    if (!el) return;
    const from = el.offsetHeight;
    running.current[i]?.cancel();
    if (show) el.open = true;
    const summary = (el.firstElementChild as HTMLElement).offsetHeight;
    const content = el.lastElementChild as HTMLElement;
    const to = show ? summary + content.offsetHeight : summary;
    el.style.overflow = "hidden";
    const a = el.animate({ height: [`${from}px`, `${to}px`] }, { duration: 400, easing: "ease" });
    running.current[i] = a;
    a.onfinish = () => { if (!show) el.open = false; el.style.overflow = ""; running.current[i] = undefined; };
  };
  const toggle = (i: number) => {
    if (open >= 0 && open !== i) slide(open, false);
    slide(i, open !== i);
    setOpen(open === i ? -1 : i);
  };

  return (
    <div className="e-n-accordion" aria-label="Accordion. Open links with Enter or Space, close with Escape, and navigate with Arrow Keys">
      {items.map((item, i) => (
        // `open` is set once and then driven by slide(), so React must not reset it.
        <details key={i} id={`${base}-${i}`} className="e-n-accordion-item" ref={(el) => { refs.current[i] = el; }} open={i === 0 || undefined}>
          <summary
            className="e-n-accordion-item-title" aria-expanded={open === i} aria-controls={`${base}-${i}`}
            onClick={(e) => { e.preventDefault(); toggle(i); }}
            onKeyDown={(e) => {
              const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
              if (step) { e.preventDefault(); (refs.current[(i + step + items.length) % items.length]?.firstElementChild as HTMLElement)?.focus(); }
              if (e.key === "Escape" && open === i) toggle(i);
            }}
          >
            <span className="e-n-accordion-item-title-header"><h3 className="e-n-accordion-item-title-text"> {item.question} </h3></span>
            <span className="e-n-accordion-item-title-icon"><span className="e-opened">{minus}</span><span className="e-closed">{plus}</span></span>
          </summary>
          <div role="region" aria-labelledby={`${base}-${i}`} className={`elementor-element ${item.styles[0] ?? ""} e-con-full e-flex e-con e-child`}>
            <div className={`elementor-element ${item.styles[1] ?? ""} e-flex e-con-boxed e-con e-child`}>
              <div className="e-con-inner">
                <div className={`elementor-element ${item.styles[2] ?? ""} elementor-widget__width-inherit elementor-widget elementor-widget-text-editor`}>{item.answer}</div>
              </div>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

export interface TabItem { title: string; subtitle: string; anchor: string; styleId: string }

export function Tabs({ items, panes }: { items: TabItem[]; panes: ReactNode[] }) {
  const base = useId();
  const [active, setActive] = useState(0);
  const [touch, setTouch] = useState(false);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const find = () => {
      const i = items.findIndex((t) => t.anchor && `#${t.anchor}` === window.location.hash);
      if (i >= 0) setActive(i);
    };
    const frame = requestAnimationFrame(() => { find(); setTouch(window.matchMedia("(hover: none)").matches); });
    window.addEventListener("hashchange", find);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", find); };
  }, [items]);
  const order = (i: number) => ({ "--n-tabs-title-order": i + 1 }) as React.CSSProperties;
  return (
    <div className="e-n-tabs e-activated" data-touch-mode={touch} aria-label="Tabs. Open items with Enter or Space, close with Escape and navigate using the Arrow keys.">
      <div className="e-n-tabs-heading" role="tablist">
        {items.map((t, i) => (
          <button
            key={i} ref={(el) => { buttons.current[i] = el; }} type="button" role="tab" id={t.anchor || `${base}-t${i}`} className="e-n-tab-title" style={order(i)}
            aria-selected={i === active} aria-controls={`${base}-p${i}`} tabIndex={i === active ? 0 : -1} onClick={() => setActive(i)}
            onKeyDown={(e) => {
              const n = items.length;
              const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
              if (to === undefined) return;
              e.preventDefault();
              buttons.current[(to + n) % n]?.focus();
            }}
          >
            <span className="e-n-tab-title-text"> {t.title} {t.subtitle ? <><br />{t.subtitle} </> : null}</span>
          </button>
        ))}
      </div>
      <div className="e-n-tabs-content">
        {items.map((t, i) => (
          <div key={i} id={`${base}-p${i}`} role="tabpanel" aria-labelledby={t.anchor || `${base}-t${i}`} style={order(i)}
            className={`${i === active ? "e-active " : ""}elementor-element ${t.styleId} e-con-full e-flex e-con e-child`}>
            {panes[i]}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TeamPopup({ name, trigger, role, children, close }: { name: string; trigger: ReactNode; role: string; children: ReactNode; close: ReactNode }) {
  // closed -> open (mounted) -> ready (visible) -> leaving (fading) -> closed
  const [phase, setPhase] = useState<"closed" | "open" | "ready" | "leaving">("closed");
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (phase === "closed") return;
    if (phase === "open") {
      document.documentElement.style.overflow = "hidden";
      const t = setTimeout(() => { setPhase("ready"); box.current?.focus(); }, 16);
      return () => clearTimeout(t);
    }
    if (phase === "leaving") {
      const t = setTimeout(() => { setPhase("closed"); document.documentElement.style.overflow = ""; from.current?.focus(); }, 500);
      return () => clearTimeout(t);
    }
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setPhase("leaving"); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase]);
  useEffect(() => () => { document.documentElement.style.overflow = ""; }, []);

  const opener = (content: ReactNode) => (
    <a href="#" role="button" aria-haspopup="dialog" aria-label={`View ${name} profile`} className="ekit-team-popup"
      onClick={(e) => { e.preventDefault(); from.current = e.currentTarget; setPhase("open"); }}>{content}</a>
  );
  const state = phase === "ready" ? "mfp-ready" : phase === "leaving" ? "mfp-ready mfp-removing" : "";
  const dismiss = (e: React.MouseEvent) => { if (!(e.target as Element).closest(".modal-content")) setPhase("leaving"); };
  return (
    <>
      {opener(trigger)}
      <div className="profile-body"><h2 className="profile-title">{opener(name)}</h2><p className="profile-designation">{role}</p></div>
      {phase !== "closed" && createPortal(
        <>
          <div className={`mfp-bg my-mfp-slide-bottom ekit-promo-popup ekit-team-modal ${state}`} />
          <div className={`mfp-wrap mfp-auto-cursor my-mfp-slide-bottom ekit-promo-popup ekit-team-modal ${state}`} tabIndex={-1} style={{ overflow: "hidden auto" }} onClick={dismiss}>
            <div className="mfp-container mfp-s-ready mfp-inline-holder"><div className="mfp-content">
              <div ref={box} className="zoom-anim-dialog elementskit-team-popup" role="dialog" aria-modal="true" aria-label={`${name}, team member details`} tabIndex={-1}>
                <div className="modal-dialog modal-dialog-centered"><div className="modal-content">
                  <button type="button" className="ekit-team-modal-close" aria-label="Close" onClick={() => setPhase("leaving")}>{close}</button>
                  {children}
                </div></div>
              </div>
            </div></div>
          </div>
        </>, document.body)}
    </>
  );
}

export interface ContactField { name: string; label: string; type: string; placeholder: string; required: boolean; options: string }

const REQUIRED = "Please fill out this field.";
const BAD_EMAIL = "Please enter an email address.";

export function ContactForm({ heading, submitLabel, successMessage, fields, preview }: { heading: ReactNode; submitLabel: string; successMessage: string; fields: ContactField[]; preview?: boolean }) {
  const [status, setStatus] = useState<"init" | "submitting" | "invalid" | "sent" | "failed">("init");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const base = useId();

  const check = (f: ContactField, raw: string) => {
    const v = raw.trim();
    if (f.required && !v) return REQUIRED;
    return f.type === "email" && v && !isEmail(v) ? BAD_EMAIL : "";
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview || status === "submitting") return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const values = Object.fromEntries(fields.map((f) => [f.name, String(fd.get(f.name) ?? "")]));
    const found = Object.fromEntries(fields.map((f) => [f.name, check(f, values[f.name])]).filter(([, m]) => m));
    setErrors(found);
    const first = fields.find((f) => found[f.name]);
    if (first) {
      setStatus("invalid");
      setMessage("One or more fields have an error. Please check and try again.");
      form.querySelector<HTMLElement>(`[name="${CSS.escape(first.name)}"]`)?.focus();
      return;
    }
    setStatus("submitting");
    setMessage("");
    const failed = "There was an error trying to send your message. Please try again later.";
    try {
      const res = await fetch("/api/forms/submit", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ form: "Contact", fields: values, [FORM_HONEYPOT]: String(fd.get(FORM_HONEYPOT) ?? ""), page: window.location.pathname }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) { form.reset(); setStatus("sent"); setMessage(successMessage); }
      else { setStatus("failed"); setMessage(json.error || failed); }
    } catch { setStatus("failed"); setMessage(failed); }
  }

  const control = (f: ContactField) => {
    const bad = errors[f.name];
    const cls = (...kinds: string[]) => ["wpcf7-form-control", ...kinds, f.required && "wpcf7-validates-as-required", bad && "wpcf7-not-valid"].filter(Boolean).join(" ");
    const shared = {
      id: `${base}-${f.name}`, name: f.name, "aria-required": f.required || undefined, "aria-invalid": Boolean(bad), "aria-describedby": bad ? `${base}-${f.name}-error` : undefined,
      onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { if (status !== "init") { const m = check(f, e.target.value); setErrors((x) => ({ ...x, [f.name]: m })); } },
    };
    if (f.type === "select") {
      return (
        <select {...shared} className={cls("wpcf7-select")} defaultValue="">
          <option value="">{f.placeholder}</option>
          {f.options.split("|").map((o) => o.trim()).filter(Boolean).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    }
    if (f.type === "textarea") return <textarea {...shared} cols={40} rows={10} maxLength={2000} className={cls("wpcf7-textarea")} placeholder={f.placeholder} />;
    const email = f.type === "email";
    return <input {...shared} type={email ? "email" : f.type === "tel" ? "tel" : "text"} size={40} maxLength={400} autoComplete={email ? "email" : undefined}
      className={cls(...(email ? ["wpcf7-email", "wpcf7-text", "wpcf7-validates-as-email"] : ["wpcf7-text"]))} placeholder={f.placeholder} />;
  };

  return (
    <div className="wpcf7">
      <form className={`wpcf7-form ${status}`} aria-label="Contact form" noValidate onSubmit={submit}>
        <div className="contact-form">
          <h3>{heading}</h3>
          {fields.map((f, i) => (
            <div key={i} className="form-group">
              <p>
                <label htmlFor={`${base}-${f.name}`}>{f.label}</label><br />
                <span className="wpcf7-form-control-wrap">
                  {control(f)}
                  {errors[f.name] && <span id={`${base}-${f.name}-error`} className="wpcf7-not-valid-tip">{errors[f.name]}</span>}
                </span>
              </p>
            </div>
          ))}
          <div style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }} aria-hidden="true">
            <input type="text" name={FORM_HONEYPOT} tabIndex={-1} autoComplete="off" aria-label="Leave this field empty" />
          </div>
          <p><input className="wpcf7-form-control wpcf7-submit has-spinner" type="submit" value={submitLabel} /><span className="wpcf7-spinner" /></p>
        </div>
        <div className="wpcf7-response-output" role="status">{message}</div>
      </form>
    </div>
  );
}

/** Tablet menu: slides in from the left. */
export function NavToggle({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const flip = () => setOpen((o) => !o);
  const on = open ? " active" : "";
  useEscape(open, () => setOpen(false));
  return (
    <nav className="ekit-wid-con ekit_menu_responsive_tablet" aria-label={label}>
      <button className="elementskit-menu-hamburger elementskit-menu-toggler" type="button" aria-expanded={open} aria-controls="main-menu" aria-label="Menu" onClick={flip}>
        <span className="elementskit-menu-hamburger-icon" /><span className="elementskit-menu-hamburger-icon" /><span className="elementskit-menu-hamburger-icon" />
      </button>
      <div id="main-menu" className={`elementskit-menu-container elementskit-menu-offcanvas-elements elementskit-navbar-nav-default ekit-nav-menu-one-page-no ekit-nav-dropdown-hover${on}`}>
        {children}
        <div className="elementskit-nav-identity-panel"><button className="elementskit-menu-close elementskit-menu-toggler" type="button" aria-label="Close menu" onClick={flip}>X</button></div>
      </div>
      <div className={`elementskit-menu-overlay elementskit-menu-offcanvas-elements elementskit-menu-toggler ekit-nav-menu--overlay${on}`} onClick={flip} />
    </nav>
  );
}

/** Phone menu: slides in from the right. */
export function OffCanvasPanel({ openIcon, closeIcon, children }: { openIcon: ReactNode; closeIcon: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const flip = (e: React.MouseEvent) => { e.preventDefault(); setOpen((o) => !o); };
  useEscape(open, () => setOpen(false));
  return (
    <div className="ekit-wid-con">
      <div className="ekit-offcanvas-toggle-wraper before">
        <a href="#" className="ekit_navSidebar-button ekit_offcanvas-sidebar" role="button" aria-haspopup="dialog" aria-expanded={open} aria-controls="mobile-menu" aria-label="Menu" onClick={flip}>{openIcon}</a>
      </div>
      <div id="mobile-menu" className={`ekit-sidebar-group info-group ekit-slide${open ? " ekit_isActive" : ""}`} role="dialog" aria-modal="true" aria-label="Menu">
        <div className="ekit-overlay ekit-bg-black" onClick={flip} />
        <div className="ekit-sidebar-widget"><div className="ekit_sidebar-widget-container">
          <div className="ekit_widget-heading before"><a href="#" className="ekit_close-side-widget" role="button" aria-label="Close menu" onClick={flip}>{closeIcon}</a></div>
          <div className="ekit_sidebar-textwidget"><div className="widgetarea_warper widgetarea_warper_editable"><div className="ekit-widget-area-container"><div className="elementor">{children}</div></div></div></div>
        </div></div>
      </div>
    </div>
  );
}

function useEscape(active: boolean, run: () => void) {
  const latest = useRef(run);
  useEffect(() => { latest.current = run; });
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") latest.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active]);
}
