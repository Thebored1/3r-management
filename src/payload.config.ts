import path from "path";
import { fileURLToPath } from "url";
import { buildConfig } from "payload";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { postgresAdapter } from "@payloadcms/db-postgres";
import sharp from "sharp";
import { seoPlugin } from "@payloadcms/plugin-seo";
import { cloudStoragePlugin } from "@payloadcms/plugin-cloud-storage";
import { supabaseMediaConfig, supabaseStorageAdapter } from "./lib/supabase-storage";
import nodemailer from "nodemailer";
import { nodemailerAdapter } from "@payloadcms/email-nodemailer";

import { Users } from "./collections/Users";
import { Media } from "./collections/Media";
import { Pages } from "./collections/Pages";
import { Submissions } from "./collections/Submissions";
import { Redirects } from "./collections/Redirects";
import { SiteSettings } from "./globals/SiteSettings";
import { submitForm } from "./endpoints/submitForm";
import { Products } from "./commerce/collections/Products";
import { ProductVariants } from "./commerce/collections/ProductVariants";
import { Carts } from "./commerce/collections/Carts";
import { Orders } from "./commerce/collections/Orders";
import { Payments } from "./commerce/collections/Payments";
import { ShippingRates } from "./commerce/collections/ShippingRates";
import { TaxRates } from "./commerce/collections/TaxRates";
import { agentManifest } from "./lib/agent-manifest";
import { extraSeoFields } from "./fields/seo";
import { pageUrl } from "./lib/site-url";
import { seedIfEmpty } from "./seed";

const dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * A known fallback secret is fine locally and dangerous in
 * production — it would sign real session tokens with a value
 * that is public in this repo. Fail loudly instead.
 */
function payloadSecret(): string {
  const secret = process.env.PAYLOAD_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PAYLOAD_SECRET must be set in production.");
  }
  return "dev-only-insecure-secret";
}

// ============================================================
// Payload provides auth, the database, media handling, drafts,
// versions and document locking. The page layout itself stays a
// JSON tree edited on our canvas, so on-page editing survives.
// ============================================================

/**
 * Email. Payload uses it for password resets and account verification, and the
 * form endpoint (src/app/(payload)/… → /api/forms/submit) uses it to notify a
 * mailbox when a submission arrives. Both silently do nothing without it, so it
 * is wired up here rather than left as an exercise.
 *
 * With SMTP_HOST set, real mail goes out. Without it, a nodemailer
 * `jsonTransport` "sends" to the server log instead of the network — so a
 * developer can see the message that would have gone, and nothing tries to
 * reach a mail server that is not there. That is fine for local work and wrong
 * for production, so a live deploy with no SMTP configured is warned about
 * rather than left to fail quietly the first time someone resets a password.
 */
function emailAdapter() {
  const host = process.env.SMTP_HOST;
  const defaultFromAddress = process.env.EMAIL_FROM || "no-reply@example.com";
  const defaultFromName = process.env.EMAIL_FROM_NAME || "3R Management";

  if (!host) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[nextblocks] SMTP_HOST is not set — password resets and form notifications " +
          "will be written to the log instead of sent. Set SMTP_* to send real email.",
      );
    }
    return nodemailerAdapter({
      defaultFromAddress,
      defaultFromName,
      transport: nodemailer.createTransport({ jsonTransport: true }),
    });
  }

  return nodemailerAdapter({
    defaultFromAddress,
    defaultFromName,
    transportOptions: {
      host,
      port: Number(process.env.SMTP_PORT || 587),
      // Implicit TLS on 465; STARTTLS (the default) on 587.
      secure: process.env.SMTP_SECURE === "true" || Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    },
  });
}

const DATABASE_URI = process.env.DATABASE_URI || "file:./payload.db";

/**
 * SQLite locally, Postgres in the cloud - chosen from the connection string
 * so the same code runs in both. A serverless host has a read-only, ephemeral
 * filesystem, so a file-backed database cannot be used there at all.
 */
const db = DATABASE_URI.startsWith("postgres")
  ? postgresAdapter({
      pool: {
        connectionString: DATABASE_URI,
        // Serverless runs many short-lived instances and each opens its own
        // pool, so the default of 10 exhausts a hosted pooler quickly. When
        // that happens Payload cannot initialise and every route 404s, which
        // does not look like a database problem at all.
        //
        // Not 1, though: Payload holds a connection for a transaction while
        // issuing other queries, so a single-connection pool deadlocks until
        // the connect timeout fires.
        max: 5,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 10_000,
      },
      // Postgres is managed by the committed migration. The dev-mode schema
      // push introspects the whole remote schema and can stop for an
      // interactive prompt, which over a pooled connection is
      // indistinguishable from a hang.
      push: false,
      // Optional: keep every CMS table in its own Postgres schema, e.g. "cms",
      // so the site can share a Supabase project with another app's public.*
      // tables. Set it before generating the migration (the schema name is
      // written into the SQL) and keep it the same in every environment.
      ...(process.env.DATABASE_SCHEMA ? { schemaName: process.env.DATABASE_SCHEMA } : {}),
    })
  : sqliteAdapter({ client: { url: DATABASE_URI } });

// Uploads go to Supabase Storage when it is configured (production), and stay
// in public/uploads otherwise (development). See src/lib/supabase-storage.ts.
const supabaseMedia = supabaseMediaConfig();

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
  },
  collections: [
    Pages,
    Media,
    Submissions,
    Redirects,
    Users,
    // The starter's shop. This site does not sell online, so it is hidden and has
    // no public endpoints; the tables stay so the schema matches the starter's.
    ...[Products, ProductVariants, Carts, Orders, Payments, ShippingRates, TaxRates].map((c) => ({ ...c, admin: { ...c.admin, hidden: true } })),
  ],
  globals: [SiteSettings],
  endpoints: [
    {
      // Self-describing contract so an agent can discover the
      // whole block vocabulary without being told.
      path: "/blocks",
      method: "get",
      handler: () => Response.json(agentManifest()),
    },
    // The one validated write path for every form on the site.
    submitForm,
  ],
  plugins: [
    ...(supabaseMedia
      ? [
          cloudStoragePlugin({
            collections: {
              media: {
                adapter: supabaseStorageAdapter(supabaseMedia),
                // Serve files straight from the public bucket URL.
                disablePayloadAccessControl: true,
              },
            },
          }),
        ]
      : []),
    seoPlugin({
      collections: ["pages"],
      // Puts the SEO fields behind their own tab instead of trailing the
      // content fields, so the editor sees "Content | SEO" rather than a
      // long scroll.
      tabbedUI: true,
      // The share image is picked from the media library, not pasted as a
      // URL — it is the one image an editor never sees on the page itself,
      // so it needs to be as easy to set as any other.
      uploadsCollection: "media",
      fields: ({ defaultFields }) => [...defaultFields, ...extraSeoFields],
      // These drive the "auto-generate" buttons next to each field. They are
      // suggestions an editor can overwrite, not what gets rendered.
      generateTitle: ({ doc }: { doc?: { title?: string } }) => doc?.title ?? "",
      generateURL: ({ doc }: { doc?: { slug?: string } }) => pageUrl(doc?.slug ?? ""),
    }),
  ],
  secret: payloadSecret(),
  db,
  // Unless SEED_ON_EMPTY=false: fill an empty database with src/seed on first start.
  onInit: seedIfEmpty,
  email: emailAdapter(),
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
});
