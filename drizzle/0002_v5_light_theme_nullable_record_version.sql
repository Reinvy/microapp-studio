ALTER TABLE "app_records" ALTER COLUMN "version_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "studio_theme" SET DEFAULT 'light';--> statement-breakpoint
UPDATE "user" SET "studio_theme" = 'light' WHERE "studio_theme" IN ('system', 'paper');--> statement-breakpoint
UPDATE "user" SET "studio_theme" = 'dark' WHERE "studio_theme" = 'lacquer';--> statement-breakpoint
UPDATE "app_records" SET "version_id" = NULL WHERE "version_id" IN (SELECT "id" FROM "app_versions" WHERE "version" = 0);--> statement-breakpoint
DELETE FROM "app_versions" WHERE "version" = 0;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_studio_theme_check" CHECK ("user"."studio_theme" in ('light', 'dark', 'system'));
