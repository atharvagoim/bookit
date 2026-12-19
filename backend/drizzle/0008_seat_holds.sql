-- The new statuses are not used in this file: PostgreSQL lets a value added inside a transaction
-- be used only once it has committed. The cancelled_at check still holds: pending and expired
-- bookings have no cancelled_at.
ALTER TYPE "public"."booking_status" ADD VALUE 'pending';--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'expired';--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "hold_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "order_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_order_id" ON "bookings" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "bookings_hold_expires_idx" ON "bookings" USING btree ("hold_expires_at") WHERE "bookings"."hold_expires_at" is not null;