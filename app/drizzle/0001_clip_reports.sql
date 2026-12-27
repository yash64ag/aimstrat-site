CREATE TABLE "clip_batch" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"notified_at" timestamp with time zone,
	"notified_clips" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clip" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "clip_batch" ADD CONSTRAINT "clip_batch_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clip_batch_user_created_idx" ON "clip_batch" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "clip" ADD CONSTRAINT "clip_batch_id_clip_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."clip_batch"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clip_batch_idx" ON "clip" USING btree ("batch_id");