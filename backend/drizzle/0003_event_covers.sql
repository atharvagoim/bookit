CREATE TABLE "event_covers" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_covers" ADD CONSTRAINT "event_covers_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
REVOKE ALL ON public.event_covers FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_covers TO app_api;
--> statement-breakpoint
ALTER TABLE public.event_covers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY event_covers_api_all ON public.event_covers FOR ALL TO app_api USING (true) WITH CHECK (true);
