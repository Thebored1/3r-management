import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "site_settings_site_alternate_locales" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"locale" varchar NOT NULL
  );
  
  ALTER TABLE "site_settings_site_alternate_locales" ADD CONSTRAINT "site_settings_site_alternate_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "site_settings_site_alternate_locales_order_idx" ON "site_settings_site_alternate_locales" USING btree ("_order");
  CREATE INDEX "site_settings_site_alternate_locales_parent_id_idx" ON "site_settings_site_alternate_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "site_settings_site_alternate_locales" CASCADE;`)
}
