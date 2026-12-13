CREATE TABLE "booking_seats" (
	"booking_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"seat" text NOT NULL,
	"released_at" timestamp with time zone,
	CONSTRAINT "booking_seats_booking_id_seat_pk" PRIMARY KEY("booking_id","seat")
);
--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "booking_seats_one_holder" ON "booking_seats" USING btree ("event_id","seat") WHERE "booking_seats"."released_at" is null;
--> statement-breakpoint
REVOKE ALL ON public.booking_seats FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.booking_seats TO app_api;
--> statement-breakpoint
GRANT SELECT ON public.booking_seats TO authenticated;
--> statement-breakpoint
ALTER TABLE public.booking_seats ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY booking_seats_api_all ON public.booking_seats FOR ALL TO app_api USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY booking_seats_read_own ON public.booking_seats FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.bookings b WHERE b.id = booking_id AND b.user_id = auth.uid()));
