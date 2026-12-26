// ============================================================
// Form submission: validation, sanitising and limits.
//
// Kept as pure functions over plain values, with no Payload or
// request in sight, for the same reason the metadata helpers are:
// the rules here are the security boundary for untrusted input
// arriving over HTTP, and a boundary you cannot test in isolation
// is one you find out about in production.
//
// The endpoint (src/endpoints/submitForm.ts) owns the stateful
// parts — the honeypot check and the rate limiter — because those
// need a request and a clock. Everything shape-related lives here.
// ============================================================

/**
 * Hidden field a real person never sees and never fills, but a bot filling in
 * every input will. A submission that carries it is dropped. The name is
 * mundane on purpose — an obviously-fake "honeypot" field is one a bot learns
 * to skip.
 */
export const FORM_HONEYPOT = "company_website";

export const FORM_LIMITS = {
  /** A form with more inputs than this is not one of ours. */
  maxFields: 40,
  maxKeyLength: 80,
  maxValueLength: 5000,
  maxFormNameLength: 80,
} as const;

export interface CleanSubmission {
  form: string;
  data: Record<string, string>;
}

export type SubmissionResult =
  | { ok: true; value: CleanSubmission }
  | { ok: false; error: string };

/**
 * Coerces any input to a safe string: control characters removed (they serve
 * no purpose in form text and break logs and terminals), trimmed, and capped.
 * Tabs and newlines are kept — a message field wants them.
 */
export function sanitizeValue(value: unknown, max: number = FORM_LIMITS.maxValueLength): string {
  return String(value ?? "")
    // Strip control characters — \p{Cc} — but keep tab, newline and carriage
    // return, which a message field legitimately contains. The Unicode
    // property escape keeps literal control bytes out of the source.
    .replace(/[^\P{Cc}\t\n\r]/gu, "")
    .trim()
    .slice(0, max);
}

export function isEmail(value: string): boolean {
  // Deliberately loose: the only email regex that is actually correct is
  // "send a confirmation and see". This rejects the obvious mistakes without
  // turning away real addresses, matching the phone check's philosophy.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function hasEnoughDigits(value: string, min = 7): boolean {
  return (value.match(/\d/g) ?? []).length >= min;
}

/**
 * Validates and cleans a raw submission body.
 *
 * The endpoint knows nothing about a given form's shape — that lives in the
 * Form block or the calling component — so this enforces what is universal:
 * structural limits that stop a payload from being a denial-of-service, plus
 * light heuristic checks on the two fields that are always wrong in the same
 * way (an email that is not one, a phone with no digits). Per-field
 * requiredness stays a client-side affordance, exactly as it was in the
 * hand-rolled form this replaces: `required` on an input is UX, and anything
 * can POST to the endpoint directly regardless.
 */
export function validateSubmission(input: { form?: unknown; fields?: unknown }): SubmissionResult {
  const form = sanitizeValue(input.form, FORM_LIMITS.maxFormNameLength);
  if (!form) return { ok: false, error: "This form is misconfigured — it has no name." };

  const raw = input.fields;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return { ok: false, error: "Please fill in the form." };
  if (entries.length > FORM_LIMITS.maxFields) {
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  const data: Record<string, string> = {};
  for (const [rawKey, rawVal] of entries) {
    const key = sanitizeValue(rawKey, FORM_LIMITS.maxKeyLength);
    if (!key) continue;
    // Only scalar values. A nested object or array is not something any form
    // input produces, so dropping it costs nothing and closes a shape the rest
    // of the pipeline would have to guard against.
    if (typeof rawVal !== "string" && typeof rawVal !== "number" && typeof rawVal !== "boolean") {
      continue;
    }
    data[key] = sanitizeValue(rawVal);
  }

  if (Object.values(data).every((v) => v === "")) {
    return { ok: false, error: "Please fill in the form." };
  }

  // Heuristic checks on the two conventional fields. Only when present and
  // filled — a form without an email field is fine, an empty optional one too.
  const email = findValue(data, "email");
  if (email && !isEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  const phone = findValue(data, "phone") ?? findValue(data, "tel");
  if (phone && !hasEnoughDigits(phone)) {
    return { ok: false, error: "Please enter a valid phone number." };
  }

  return { ok: true, value: { form, data } };
}

/** Lookup by meaning: "Email" and "your-email" are both validated as "email". */
function findValue(data: Record<string, string>, key: string): string | undefined {
  const found = Object.keys(data).find((k) => k.toLowerCase().replace(/^your[-_\s]+/, "") === key);
  return found ? data[found] : undefined;
}
