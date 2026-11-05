import type { Endpoint, PayloadRequest } from "payload";
import { addDataAndFileToRequest } from "payload";
import { FORM_HONEYPOT, sanitizeValue, validateSubmission } from "@/lib/forms";

// ============================================================
// POST /api/forms/submit
//
// The one write path for every form on the site. It owns the
// parts that need a request and a clock — the honeypot check and
// the rate limiter — and hands the body to validateSubmission
// (src/lib/forms.ts) for everything shape-related.
//
// The submission is stored with overrideAccess, because the
// collection denies create to everyone: this endpoint, having
// run the checks, is the only thing allowed to write one.
// ============================================================

const RATE_LIMIT = { max: 5, windowMs: 60_000 };

/**
 * Per-IP rate limit, in memory. Best-effort by design: it resets on redeploy
 * and is per-instance, so it slows a script down rather than stopping a
 * distributed flood. Matching the guard the hand-rolled admin used — a real
 * deployment behind a CDN should lean on the edge for this.
 */
const hits = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT.max;
}

function clientIp(req: PayloadRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0].trim() || "local";
}

/** Notify a mailbox, best-effort: the submission is already saved, so a mail
 *  failure must not fail the request or the visitor loses their message. */
async function notify(req: PayloadRequest, form: string, data: Record<string, string>): Promise<void> {
  const to = process.env.FORM_NOTIFY_TO || process.env.EMAIL_FROM;
  if (!to) return;
  const lines = Object.entries(data).map(([k, v]) => `${k}: ${v}`).join("\n");
  try {
    await req.payload.sendEmail({
      to,
      subject: `New “${form}” submission`,
      text: `A new submission from the ${form} form:\n\n${lines}\n`,
    });
  } catch (cause) {
    req.payload.logger.error({ msg: "[forms] notification email failed", cause });
  }
}

export const submitForm: Endpoint = {
  path: "/forms/submit",
  method: "post",
  handler: async (req: PayloadRequest) => {
    await addDataAndFileToRequest(req);
    const body = (req.data ?? {}) as Record<string, unknown>;

    // Honeypot: a filled hidden field means a bot. Answer 200 OK so it learns
    // nothing — a rejection tells it which field to leave alone next time.
    if (typeof body[FORM_HONEYPOT] === "string" && body[FORM_HONEYPOT].trim() !== "") {
      return Response.json({ ok: true });
    }

    if (isRateLimited(clientIp(req))) {
      return Response.json(
        { ok: false, error: "Too many submissions. Please wait a minute and try again." },
        { status: 429 },
      );
    }

    const result = validateSubmission({ form: body.form, fields: body.fields });
    if (!result.ok) {
      return Response.json({ ok: false, error: result.error }, { status: 400 });
    }

    const { form, data } = result.value;
    try {
      await req.payload.create({
        collection: "submissions",
        overrideAccess: true, // the collection denies create; this is the gate
        data: {
          form,
          data,
          name: findField(data, "name"),
          email: findField(data, "email"),
          page: sanitizeValue(body.page, 300),
        },
      });
    } catch (cause) {
      req.payload.logger.error({ msg: "[forms] could not store submission", cause });
      return Response.json(
        { ok: false, error: "Something went wrong saving your message. Please try again." },
        { status: 500 },
      );
    }

    await notify(req, form, data);
    return Response.json({ ok: true });
  },
};

/** Case-insensitive pluck for the columns lifted onto the submission row. */
function findField(data: Record<string, string>, key: string): string {
  const found = Object.keys(data).find((k) => k.toLowerCase() === key);
  return found ? data[found] : "";
}
