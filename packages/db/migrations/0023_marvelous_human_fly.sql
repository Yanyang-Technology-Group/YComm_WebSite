CREATE TABLE "oauth_configuration" (
	"provider" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"encrypted_secret" text NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "oauth_configuration" ADD CONSTRAINT "oauth_configuration_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;