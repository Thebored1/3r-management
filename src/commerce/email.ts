import type { Payload } from "payload";
import { formatMoney } from "./pricing";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Order emails. Best-effort: sendOrderEmails never throws into checkout — the
// order is already saved, so a mail failure must not fail the request. Uses the
// Payload email adapter configured in payload.config (real SMTP if set, otherwise
// nodemailer jsonTransport logs the message in dev).

export interface OrderEmailData {
  orderNumber: string;
  name: string;
  email: string;
  currency: string;
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  paymentStatus: string;
  items: { title: string; quantity: number; lineTotal: number }[];
  shippingAddress?: {
    line1?: string;
    line2?: string;
    city?: string;
    region?: string;
    postalCode?: string;
    country?: string;
  };
}

function lineList(o: OrderEmailData): string {
  return o.items
    .map((i) => `  ${i.title} × ${i.quantity} — ${formatMoney(i.lineTotal, o.currency)}`)
    .join("\n");
}

function addressBlock(o: OrderEmailData): string {
  const a = o.shippingAddress ?? {};
  return [a.line1, a.line2, [a.city, a.region].filter(Boolean).join(", "), a.postalCode, a.country]
    .filter(Boolean)
    .join("\n");
}

function paymentLine(o: OrderEmailData): string {
  return o.paymentStatus === "paid"
    ? "Payment: received. Thank you."
    : "Payment: awaiting — our team will be in touch to confirm payment and delivery.";
}

export function orderConfirmationEmail(o: OrderEmailData): { subject: string; text: string; html: string } {
  const subject = `Your order ${o.orderNumber}`;
  const text =
    `Hi ${o.name || "there"},\n\nThank you for your order ${o.orderNumber}.\n\n` +
    `${lineList(o)}\n\n` +
    `Subtotal: ${formatMoney(o.subtotal, o.currency)}\n` +
    `Shipping: ${formatMoney(o.shipping, o.currency)}\n` +
    `Tax: ${formatMoney(o.tax, o.currency)}\n` +
    `Total: ${formatMoney(o.total, o.currency)}\n\n` +
    `${paymentLine(o)}\n\n` +
    (addressBlock(o) ? `Shipping to:\n${addressBlock(o)}\n\n` : "") +
    `We'll be in touch shortly.\n`;
  const html =
    `<p>Hi ${o.name || "there"},</p><p>Thank you for your order <strong>${o.orderNumber}</strong>.</p>` +
    `<ul>${o.items.map((i) => `<li>${i.title} × ${i.quantity} — ${formatMoney(i.lineTotal, o.currency)}</li>`).join("")}</ul>` +
    `<p>Subtotal: ${formatMoney(o.subtotal, o.currency)}<br>Shipping: ${formatMoney(o.shipping, o.currency)}<br>Tax: ${formatMoney(o.tax, o.currency)}<br><strong>Total: ${formatMoney(o.total, o.currency)}</strong></p>` +
    `<p>${paymentLine(o)}</p>` +
    (addressBlock(o) ? `<p>Shipping to:<br>${addressBlock(o).replace(/\n/g, "<br>")}</p>` : "");
  return { subject, text, html };
}

export function orderNotificationEmail(o: OrderEmailData): { subject: string; text: string; html: string } {
  const subject = `New order ${o.orderNumber} — ${formatMoney(o.total, o.currency)} from ${o.name}`;
  const text =
    `New order ${o.orderNumber}\n\nFrom: ${o.name} <${o.email}>\n\n${lineList(o)}\n\n` +
    `Subtotal: ${formatMoney(o.subtotal, o.currency)}\nShipping: ${formatMoney(o.shipping, o.currency)}\nTax: ${formatMoney(o.tax, o.currency)}\nTotal: ${formatMoney(o.total, o.currency)}\n` +
    `${paymentLine(o)}\n\n` +
    (addressBlock(o) ? `Ship to:\n${addressBlock(o)}\n` : "");
  return { subject, text, html: text.replace(/\n/g, "<br>") };
}

/** Send the buyer confirmation + merchant notification. Never throws. */
export async function sendOrderEmails(payload: Payload, order: OrderEmailData): Promise<void> {
  try {
    const conf = orderConfirmationEmail(order);
    await payload.sendEmail({ to: order.email, subject: conf.subject, text: conf.text, html: conf.html });
    const notify = process.env.ORDER_NOTIFY_TO || process.env.EMAIL_FROM;
    if (notify) {
      const n = orderNotificationEmail(order);
      await payload.sendEmail({ to: notify, subject: n.subject, text: n.text, html: n.html });
    }
  } catch (cause) {
    (payload as any).logger?.error?.({ msg: "[commerce] order email failed", cause });
  }
}
