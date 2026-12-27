CREATE TABLE "fight_report" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"clip_id" text NOT NULL,
	"fight_id" text,
	"fight_index" integer,
	"from_s" real NOT NULL,
	"to_s" real NOT NULL,
	"kinds" jsonb NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"engine_version" text,
	"fight" jsonb,
	"status" text DEFAULT 'new' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fight_report" ADD CONSTRAINT "fight_report_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fight_report" ADD CONSTRAINT "fight_report_clip_id_clip_id_fk" FOREIGN KEY ("clip_id") REFERENCES "public"."clip"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fight_report_status_idx" ON "fight_report" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "fight_report_clip_idx" ON "fight_report" USING btree ("clip_id");