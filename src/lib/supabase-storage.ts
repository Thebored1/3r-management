import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Adapter } from "@payloadcms/plugin-cloud-storage/types";

// ============================================================
// Media uploads on Supabase Storage.
//
// A serverless host has no persistent disk, so uploads cannot stay in
// public/uploads once deployed. With these three set, the Media collection
// stores files in a public Supabase Storage bucket instead and serves them
// from the bucket's public URL. Without them, uploads stay on local disk,
// which is right for development.
//
//   NEXT_PUBLIC_SUPABASE_URL   the project URL (https://<ref>.supabase.co)
//   SUPABASE_SERVICE_ROLE_KEY  the service-role key: server-side only, never
//                              sent to the browser
//   SUPABASE_MEDIA_BUCKET      the bucket name, e.g. "media"; must be PUBLIC
//
// The bucket can be created by SQL (scripts/supabase-setup-sql.mjs adds it to
// the setup file) or in the dashboard. Uploads use the service-role key, which
// bypasses storage RLS, so no storage policies are needed.
// ============================================================

export function supabaseMediaConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_MEDIA_BUCKET;
  return url && key && bucket ? { url, key, bucket } : null;
}

const objectPath = (filename: string, prefix?: string) => (prefix ? `${prefix.replace(/\/+$/, "")}/${filename}` : filename);

export function supabaseStorageAdapter(cfg: { url: string; key: string; bucket: string }): Adapter {
  let client: SupabaseClient | null = null;
  const storage = () => {
    client ??= createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
    return client.storage.from(cfg.bucket);
  };
  const publicUrl = (path: string) => storage().getPublicUrl(path).data.publicUrl;

  return ({ prefix }) => ({
    name: "supabase-storage",

    generateURL: ({ filename, prefix: docPrefix }) => publicUrl(objectPath(filename, docPrefix ?? prefix)),

    handleUpload: async ({ file, data }) => {
      const path = objectPath(file.filename, data?.prefix ?? prefix);
      const { error } = await storage().upload(path, file.buffer, {
        contentType: file.mimeType,
        upsert: true,
        cacheControl: "31536000",
      });
      if (error) throw new Error(`Supabase Storage upload failed for ${path}: ${error.message}`);
      return data;
    },

    handleDelete: async ({ filename, doc }) => {
      const path = objectPath(filename, doc?.prefix ?? prefix);
      const { error } = await storage().remove([path]);
      if (error) throw new Error(`Supabase Storage delete failed for ${path}: ${error.message}`);
    },

    // Files are served straight from the public bucket URL; this only covers a
    // request that still arrives at Payload's own file route.
    staticHandler: (_req, { params }) =>
      Response.redirect(publicUrl(objectPath(params.filename, params.prefix ?? prefix)), 302),
  });
}
