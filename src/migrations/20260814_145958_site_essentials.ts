import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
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
  CREATE INDEX "payload_locked_documents_rels_submissions_id_idx" ON "payload_locked_documents_rels" USING btree ("submissions_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "submissions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_site_identifiers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_header_items_children" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "submissions" CASCADE;
  DROP TABLE "site_settings_site_identifiers" CASCADE;
  DROP TABLE "site_settings_header_items_children" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_submissions_fk";
  
  DROP INDEX "payload_locked_documents_rels_submissions_id_idx";
  ALTER TABLE "pages" DROP COLUMN "meta_custom_schema";
  ALTER TABLE "_pages_v" DROP COLUMN "version_meta_custom_schema";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "submissions_id";
  ALTER TABLE "site_settings" DROP COLUMN "site_custom_schema";`)
}
