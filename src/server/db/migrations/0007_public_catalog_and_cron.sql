CREATE TABLE "cron_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"job_name" text DEFAULT 'platform-maintenance' NOT NULL,
	"trigger_source" text DEFAULT 'cron' NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"processed_jobs" integer DEFAULT 0 NOT NULL,
	"interventions_created" integer DEFAULT 0 NOT NULL,
	"reminders_sent" integer DEFAULT 0 NOT NULL,
	"tokens_pruned" integer DEFAULT 0 NOT NULL,
	"summary" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "required_tier" text DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "office_hour_sessions" ADD COLUMN "reminder_sent_at" timestamp;