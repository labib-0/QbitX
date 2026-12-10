CREATE TABLE "capstone_team_members" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'Developer' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "capstone_team_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"assignee_id" text,
	"assignee_name" text,
	"pr_url" text,
	"milestone_tag" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "career_role_blueprints" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"track_slug" text NOT NULL,
	"required_skills" jsonb DEFAULT '[]'::jsonb,
	"academic_prerequisites" jsonb DEFAULT '[]'::jsonb,
	"recommended_course_ids" jsonb DEFAULT '[]'::jsonb,
	"recommended_project_ids" jsonb DEFAULT '[]'::jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "career_role_blueprints_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "peer_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"task_id" text,
	"reviewer_id" text NOT NULL,
	"reviewer_name" text NOT NULL,
	"target_submission_url" text,
	"rating" integer DEFAULT 5 NOT NULL,
	"comment" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_milestone_progress" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"project_id" text NOT NULL,
	"milestone_id" text NOT NULL,
	"status" text DEFAULT 'not_started' NOT NULL,
	"checklist_completed" jsonb DEFAULT '[]'::jsonb,
	"pr_url" text,
	"submission_notes" text,
	"mentor_feedback" text,
	"reviewed_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "skill_assessments" ADD COLUMN "verification_status" text DEFAULT 'self_assessed' NOT NULL;--> statement-breakpoint
ALTER TABLE "skill_assessments" ADD COLUMN "evidence_summary" text;--> statement-breakpoint
ALTER TABLE "skill_assessments" ADD COLUMN "last_verified_at" timestamp;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "target_role_slug" text;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "academic_subjects" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "diagnostic_score" integer;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD COLUMN "diagnostic_answers" jsonb;--> statement-breakpoint
ALTER TABLE "capstone_team_members" ADD CONSTRAINT "capstone_team_members_team_id_capstone_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."capstone_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capstone_team_members" ADD CONSTRAINT "capstone_team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capstone_team_tasks" ADD CONSTRAINT "capstone_team_tasks_team_id_capstone_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."capstone_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capstone_team_tasks" ADD CONSTRAINT "capstone_team_tasks_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_team_id_capstone_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."capstone_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_task_id_capstone_team_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."capstone_team_tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_reviews" ADD CONSTRAINT "peer_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_milestone_progress" ADD CONSTRAINT "student_milestone_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_milestone_progress" ADD CONSTRAINT "student_milestone_progress_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_milestone_progress" ADD CONSTRAINT "student_milestone_progress_milestone_id_project_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."project_milestones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "capstone_team_member_idx" ON "capstone_team_members" USING btree ("team_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_project_milestone_idx" ON "student_milestone_progress" USING btree ("user_id","milestone_id");