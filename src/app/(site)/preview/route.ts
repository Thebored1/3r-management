import { draftMode, headers as nextHeaders } from "next/headers";
import { redirect } from "next/navigation";
import { getPayload } from "payload";
import config from "@payload-config";

// ============================================================
// GET /preview?path=/some/page
//
// Turns on Next draft mode and sends the editor to the page, where
// the catch-all then renders the latest draft instead of the
// published version. Gated by a real Payload session — drafts are
// private, so only a signed-in editor may enter preview. The
// "Preview" button in the admin links here (see Pages.admin.preview).
//
// Under (site), not /api, because Payload owns the /api namespace.
// ============================================================

export async function GET(request: Request): Promise<Response> {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: await nextHeaders() });
  if (!user) {
    return new Response("Sign in to the admin to preview drafts.", { status: 401 });
  }

  (await draftMode()).enable();

  // Only ever redirect to a local path — never an attacker-supplied absolute
  // URL (a protocol-relative "//evil.com" is treated as external and refused).
  const path = new URL(request.url).searchParams.get("path") ?? "/";
  const safe = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  redirect(safe);
}
