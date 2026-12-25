ALTER TABLE "ai_conversations" ADD COLUMN IF NOT EXISTS "mode" text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_conversations" ADD COLUMN IF NOT EXISTS "context_title" text;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD COLUMN IF NOT EXISTS "metadata" jsonb;