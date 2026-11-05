import { describe, it, expect } from "vitest";
import {
  sanitizeValue,
  isEmail,
  hasEnoughDigits,
  validateSubmission,
  FORM_LIMITS,
} from "@/lib/forms";

/**
 * This is the boundary for untrusted input arriving over HTTP, so the tests
 * are about what gets *rejected* and what gets *stripped* — the cases where a
 * lax check quietly lets a bad payload through, not the happy path.
 */

describe("sanitizeValue", () => {
  it("removes a control character mid-string but keeps surrounding text", () => {
    const dirty = "a" + String.fromCharCode(1) + "b" + String.fromCharCode(9) + "c";
    // \x01 stripped, \x09 (tab) kept.
    expect(sanitizeValue(dirty)).toBe("ab\tc");
  });

  it("keeps tab and newline, removes NUL and DEL", () => {
    const s = "line1" + String.fromCharCode(10) + "line2" + String.fromCharCode(0) + String.fromCharCode(127);
    expect(sanitizeValue(s)).toBe("line1\nline2");
  });

  it("trims and caps length", () => {
    expect(sanitizeValue("   hi   ")).toBe("hi");
    expect(sanitizeValue("x".repeat(10_000)).length).toBe(FORM_LIMITS.maxValueLength);
  });

  it("coerces non-strings", () => {
    expect(sanitizeValue(42)).toBe("42");
    expect(sanitizeValue(null)).toBe("");
    expect(sanitizeValue(undefined)).toBe("");
  });
});

describe("isEmail / hasEnoughDigits", () => {
  it("accepts a plausible email, rejects the obvious mistakes", () => {
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("no-at-sign")).toBe(false);
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("a @b.co")).toBe(false);
  });

  it("counts digits loosely, the way real phone numbers are written", () => {
    expect(hasEnoughDigits("(555) 555-0142")).toBe(true);
    expect(hasEnoughDigits("call me")).toBe(false);
  });
});

describe("validateSubmission", () => {
  const ok = { form: "Contact", fields: { name: "Ada", email: "ada@example.com" } };

  it("accepts a well-formed submission and returns cleaned data", () => {
    const r = validateSubmission(ok);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.form).toBe("Contact");
      expect(r.value.data).toEqual({ name: "Ada", email: "ada@example.com" });
    }
  });

  it("rejects a submission with no form name", () => {
    expect(validateSubmission({ fields: { a: "b" } }).ok).toBe(false);
  });

  it("rejects a non-object fields payload", () => {
    // A DoS shape or a probe, not something a form produces.
    expect(validateSubmission({ form: "X", fields: "nope" }).ok).toBe(false);
    expect(validateSubmission({ form: "X", fields: ["a", "b"] }).ok).toBe(false);
  });

  it("rejects an empty or all-blank submission", () => {
    expect(validateSubmission({ form: "X", fields: {} }).ok).toBe(false);
    expect(validateSubmission({ form: "X", fields: { a: "", b: "   " } }).ok).toBe(false);
  });

  it("rejects far too many fields", () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < FORM_LIMITS.maxFields + 5; i++) many[`f${i}`] = "x";
    expect(validateSubmission({ form: "X", fields: many }).ok).toBe(false);
  });

  it("drops non-scalar field values rather than storing them", () => {
    const r = validateSubmission({
      form: "X",
      fields: { name: "Ada", nested: { evil: true }, list: [1, 2] },
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.data).toEqual({ name: "Ada" });
  });

  it("validates an email field when present, case-insensitively", () => {
    expect(validateSubmission({ form: "X", fields: { Email: "not-an-email" } }).ok).toBe(false);
    expect(validateSubmission({ form: "X", fields: { Email: "a@b.co" } }).ok).toBe(true);
  });

  it("validates a phone field when present", () => {
    expect(validateSubmission({ form: "X", fields: { phone: "abc" } }).ok).toBe(false);
    expect(validateSubmission({ form: "X", fields: { phone: "555-555-0142" } }).ok).toBe(true);
  });

  it("does not require an email or phone field to exist", () => {
    // A newsletter form with only a name is valid.
    expect(validateSubmission({ form: "X", fields: { name: "Ada" } }).ok).toBe(true);
  });

  it("sanitises values, so stored data carries no control characters", () => {
    const r = validateSubmission({ form: "X", fields: { name: "Ada" + String.fromCharCode(0) } });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.data.name).toBe("Ada");
  });
});
