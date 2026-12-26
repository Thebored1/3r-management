import { isEmail } from "./forms";

// The notification email for a form submission. Pure, so it can be tested:
// every value here was typed by a stranger and must be escaped.

/** "your-name" -> "name": the field's meaning, whatever the form calls it. */
export const fieldKey = (name: string) => name.toLowerCase().replace(/^your[-_\s]+/, "");

/** Finds a value by meaning, e.g. "email" matches "Email" and "your-email". */
export function findField(data: Record<string, string>, key: string): string {
  const found = Object.keys(data).find((k) => fieldKey(k) === key);
  return found ? data[found] : "";
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const label = (name: string) => { const k = fieldKey(name).replace(/[-_]+/g, " "); return k.charAt(0).toUpperCase() + k.slice(1); };

export interface FormEmail { subject: string; text: string; html: string; replyTo?: string }

export function buildFormEmail({ form, data, page, siteName, adminUrl }: { form: string; data: Record<string, string>; page: string; siteName: string; adminUrl: string }): FormEmail {
  const rows = Object.entries(data).filter(([, v]) => v);
  const name = oneLine(findField(data, "name")).slice(0, 80), email = findField(data, "email").trim();
  const cells = rows.map(([k, v]) => `<tr><td style="padding:10px 16px 10px 0;color:#5a5a5a;font-size:13px;vertical-align:top;white-space:nowrap">${escape(label(k))}</td><td style="padding:10px 0;color:#121f16;font-size:15px;line-height:1.5">${escape(v).replace(/\r?\n/g, "<br>")}</td></tr>`).join("");
  return {
    subject: name ? `New enquiry from ${name}` : `New ${oneLine(form)} enquiry`,
    ...(isEmail(email) ? { replyTo: email } : {}),
    text: [`New enquiry from the ${oneLine(form)} form on ${siteName}`, "", ...rows.map(([k, v]) => `${label(k)}: ${v}`), "", `Sent from: ${page || "/"}`, `All enquiries: ${adminUrl}`].join("\n"),
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f8f5;font-family:Roboto,Arial,sans-serif"><table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;border-collapse:separate;overflow:hidden"><tr><td style="background:#121f16;padding:20px 28px;color:#dfa410;font-size:17px;font-weight:600">${escape(siteName)}: new enquiry</td></tr><tr><td style="padding:18px 28px"><table role="presentation" width="100%">${cells}</table><p style="margin:20px 0 6px;color:#5a5a5a;font-size:13px">Sent from ${escape(page || "/")}.${isEmail(email) ? " Reply to this email to answer them directly." : ""}</p><p style="margin:0;font-size:13px"><a href="${escape(adminUrl)}" style="color:#007a11">See all enquiries</a></p></td></tr></table></body></html>`,
  };
}
