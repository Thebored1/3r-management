import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

// GET /exit-preview?path=/some/page — leaves draft mode and returns to the
// published page. Linked from the preview banner (see the (site) page).
export async function GET(request: Request): Promise<Response> {
  (await draftMode()).disable();
  const path = new URL(request.url).searchParams.get("path") ?? "/";
  redirect(path.startsWith("/") && !path.startsWith("//") ? path : "/");
}
