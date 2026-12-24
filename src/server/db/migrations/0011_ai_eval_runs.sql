CREATE TABLE "ai_eval_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"run_label" text NOT NULL,
	"dataset_version" text DEFAULT '1.0.0' NOT NULL,
	"retrieval_mode" text NOT NULL,
	"judge_provider" text NOT NULL,
	"judge_model" text NOT NULL,
	"recall_at_3" real DEFAULT 0 NOT NULL,
	"recall_at_5" real DEFAULT 0 NOT NULL,
	"mrr" real DEFAULT 0 NOT NULL,
	"avg_faithfulness" real,
	"avg_technical_correctness" real,
	"avg_pedagogical_clarity" real,
	"avg_latency_ms" integer DEFAULT 0 NOT NULL,
	"cases_total" integer DEFAULT 0 NOT NULL,
	"cases_passed" integer DEFAULT 0 NOT NULL,
	"details_json" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
