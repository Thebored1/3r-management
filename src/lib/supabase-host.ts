/**
 * The Supabase project's hostname (from NEXT_PUBLIC_SUPABASE_URL), or "" when
 * unset. Uploads on Supabase Storage are served from it, so the image
 * optimiser (next.config.ts) and the CSP's img-src (src/proxy.ts) allow it.
 * No imports on purpose: next.config.ts and the proxy both load this.
 */
export function supabaseHostname(): string {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : "";
  } catch {
    return "";
  }
}
