CREATE TABLE "rag_chunks" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"chunk_strategy" text DEFAULT 'semantic' NOT NULL,
	"token_count" integer DEFAULT 0 NOT NULL,
	"embedding_json" jsonb NOT NULL,
	"embedding_dim" integer DEFAULT 768 NOT NULL,
	"embedding_provider" text DEFAULT 'lexical-hash' NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rag_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"course_id" text,
	"lesson_id" text,
	"title" text NOT NULL,
	"source_url" text,
	"content_hash" text NOT NULL,
	"chunk_strategy" text DEFAULT 'semantic' NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rag_chunks" ADD CONSTRAINT "rag_chunks_document_id_rag_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."rag_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rag_documents" ADD CONSTRAINT "rag_documents_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rag_documents" ADD CONSTRAINT "rag_documents_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rag_documents_source_uidx" ON "rag_documents" USING btree ("source_type","source_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rag_chunks_document_id" ON "rag_chunks" USING btree ("document_id","chunk_index");
--> statement-breakpoint
ALTER TABLE "rag_chunks" ADD COLUMN IF NOT EXISTS "search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("content", ''))) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_rag_chunks_search_vector_gin" ON "rag_chunks" USING gin ("search_vector");
--> statement-breakpoint
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
  EXECUTE 'ALTER TABLE "rag_chunks" ADD COLUMN IF NOT EXISTS "embedding" vector(768)';
  EXECUTE 'CREATE INDEX IF NOT EXISTS "idx_rag_chunks_embedding_hnsw" ON "rag_chunks" USING hnsw ("embedding" vector_cosine_ops)';
EXCEPTION WHEN OTHERS THEN
  NULL;
END
$$;