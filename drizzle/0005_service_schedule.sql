ALTER TABLE "vehicles" ADD COLUMN "service_schedule" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "alert_snoozes" jsonb DEFAULT '{}'::jsonb NOT NULL;
