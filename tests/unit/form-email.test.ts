import { describe, it, expect } from "vitest";
import { buildFormEmail, findField } from "@/lib/form-email";

const base = { form: "Contact", page: "/contact-us", siteName: "Example", adminUrl: "https://example.com/admin" };

describe("form notification email", () => {
  it("finds fields by meaning, not exact name", () => {
    expect(findField({ "your-name": "Ada" }, "name")).toBe("Ada");
    expect(findField({ Email: "ada@example.com" }, "email")).toBe("ada@example.com");
    expect(findField({ organisation: "X" }, "name")).toBe("");
  });
  it("replies go to the sender only when the address is valid", () => {
    expect(buildFormEmail({ ...base, data: { "your-email": "ada@example.com" } }).replyTo).toBe("ada@example.com");
    expect(buildFormEmail({ ...base, data: { "your-email": "nope" } })).not.toHaveProperty("replyTo");
  });
  it("escapes what the visitor typed", () => {
    const { html } = buildFormEmail({ ...base, data: { "your-message": '<img src=x onerror="alert(1)">\nline 2' } });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;<br>line 2");
  });
  it("keeps line breaks out of the subject", () => {
    expect(buildFormEmail({ ...base, data: { "your-name": "Ada\r\nBcc: x@example.com" } }).subject).toBe("New enquiry from Ada Bcc: x@example.com");
  });
});
