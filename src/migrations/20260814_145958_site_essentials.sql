-- nextblocks - schema update for Supabase (Postgres)
--
-- Extracted verbatim from src/migrations/20260814_145958_site_essentials.ts, which is what
-- `payload migrate` would run. Paste the whole file into the Supabase SQL
-- editor and run it once.
--
-- Wrapped in a transaction: if any statement fails nothing is applied, so you
-- can fix it and re-run rather than being left half-migrated.
--
-- The final INSERT records the migration in `payload_migrations`. Without it
-- Payload treats the migration as outstanding and tries to apply it again on
-- the next deploy, which then fails on objects that already exist.

BEGIN;
   CREATE TABLE "submissions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"form" varchar NOT NULL,
  	"name" varchar,
  	"email" varchar,
  	"page" varchar,
  	"data" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_settings_site_identifiers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"value" varchar NOT NULL
  );
  
  CREATE TABLE "site_settings_header_items_children" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"href" varchar NOT NULL
  );
  
  ALTER TABLE "pages" ADD COLUMN "meta_custom_schema" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_meta_custom_schema" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "submissions_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "site_custom_schema" varchar;
  ALTER TABLE "site_settings_site_identifiers" ADD CONSTRAINT "site_settings_site_identifiers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_header_items_children" ADD CONSTRAINT "site_settings_header_items_children_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings_header_items"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "submissions_updated_at_idx" ON "submissions" USING btree ("updated_at");
  CREATE INDEX "submissions_created_at_idx" ON "submissions" USING btree ("created_at");
  CREATE INDEX "site_settings_site_identifiers_order_idx" ON "site_settings_site_identifiers" USING btree ("_order");
  CREATE INDEX "site_settings_site_identifiers_parent_id_idx" ON "site_settings_site_identifiers" USING btree ("_parent_id");
  CREATE INDEX "site_settings_header_items_children_order_idx" ON "site_settings_header_items_children" USING btree ("_order");
  CREATE INDEX "site_settings_header_items_children_parent_id_idx" ON "site_settings_header_items_children" USING btree ("_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_submissions_fk" FOREIGN KEY ("submissions_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_submissions_id_idx" ON "payload_locked_documents_rels" USING btree ("submissions_id");

-- Mark this migration as applied, exactly as `payload migrate` would.
-- The batch number continues from whatever is already recorded, so the
-- history stays in order however many updates come later.
INSERT INTO "payload_migrations" ("name", "batch", "updated_at", "created_at")
SELECT '20260814_145958_site_essentials', COALESCE(MAX("batch"), 0) + 1, now(), now() FROM "payload_migrations";

COMMIT;
