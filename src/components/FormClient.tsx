"use client";

import { useState, type FormEvent } from "react";
import { FORM_HONEYPOT } from "@/lib/forms";

// ============================================================
// The interactive form.
//
// A small client island: the public site ships no editor code,
// but a form has to run in the browser to post without a full
// page reload and show its own success and error states. Used by
// the on-canvas Form block and available to hand-written pages
// directly — both post to /api/forms/submit.
//
// In the editor it renders in preview mode, so clicking Submit on
// the canvas does not fire a real submission.
// ============================================================

export interface FormFieldDef {
  label: string;
  name: string;
  /** text | email | tel | textarea | number — anything else is treated as text. */
  type: string;
  required?: boolean;
}

export interface FormClientProps {
  formName: string;
  fields: FormFieldDef[];
  submitLabel?: string;
  successMessage?: string;
  /** Editor canvas: render the controls but do not submit. */
  preview?: boolean;
}

type Status = "idle" | "sending" | "ok" | "error";

export default function FormClient({
  formName,
  fields,
  submitLabel = "Send",
  successMessage = "Thanks — we’ll be in touch shortly.",
  preview = false,
}: FormClientProps) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview || status === "sending") return;

    const formEl = event.currentTarget;
    const fd = new FormData(formEl);
    const data: Record<string, string> = {};
    for (const field of fields) {
      if (field.name) data[field.name] = String(fd.get(field.name) ?? "");
    }

    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/forms/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          form: formName,
          fields: data,
          // Sent as the bots see it — a filled honeypot is dropped server-side.
          [FORM_HONEYPOT]: String(fd.get(FORM_HONEYPOT) ?? ""),
          page: typeof window !== "undefined" ? window.location.pathname : "",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) {
        setStatus("ok");
        formEl.reset();
      } else {
        setError(json.error || "Something went wrong. Please try again.");
        setStatus("error");
      }
    } catch {
      setError("Could not reach the server. Please check your connection and try again.");
      setStatus("error");
    }
  }

  if (status === "ok") {
    return (
      <p role="status" className="rounded-xl border border-black/10 bg-black/[0.02] px-4 py-3 text-[15px]">
        {successMessage}
      </p>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-black/40";

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      {fields.map((field, i) => {
        const id = `${field.name || "field"}-${i}`;
        const isTextarea = field.type === "textarea";
        return (
          <label key={id} htmlFor={id} className="grid gap-1.5 text-[14px]">
            <span className="opacity-70">
              {field.label}
              {field.required ? <span aria-hidden="true"> *</span> : null}
            </span>
            {isTextarea ? (
              <textarea id={id} name={field.name} required={field.required} rows={4} className={inputClass} />
            ) : (
              <input
                id={id}
                name={field.name}
                type={["email", "tel", "number"].includes(field.type) ? field.type : "text"}
                required={field.required}
                className={inputClass}
              />
            )}
          </label>
        );
      })}

      {/* Honeypot: hidden from people and assistive tech, catnip for bots. */}
      <input
        type="text"
        name={FORM_HONEYPOT}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
      />

      {status === "error" ? (
        <p role="alert" className="text-[14px] text-red-700">
          {error}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={status === "sending"}
          className="rounded-full bg-neutral-900 px-6 py-3 text-[14px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {status === "sending" ? "Sending…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
