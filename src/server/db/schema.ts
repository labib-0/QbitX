import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  real,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ==========================================
// 1. BETTER AUTH TABLES (PostgreSQL Core)
// ==========================================

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("student"), // 'student' | 'mentor' | 'admin' | 'super_admin'
  status: text("status").notNull().default("active"), // 'active' | 'suspended'
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  idToken: text("id_token"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ==========================================
// 2. USER PROFILES
// ==========================================

export const studentProfiles = pgTable("student_profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  university: text("university"),
  department: text("department"),
  studentId: text("student_id"),
  academicYear: text("academic_year"),
  experienceLevel: text("experience_level").default("beginner"),
  track: text("track").default("Web & AI Engineering"),
  learningGoals: jsonb("learning_goals").$type<string[]>().default([]),
  selectedSkills: jsonb("selected_skills").$type<string[]>().default([]),
  careerInterests: jsonb("career_interests").$type<string[]>().default([]),
  weeklyHours: text("weekly_hours").default("10"),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  targetRoleSlug: text("target_role_slug"),
  academicSubjects: jsonb("academic_subjects").$type<string[]>().default([]),
  diagnosticScore: integer("diagnostic_score"),
  diagnosticAnswers: jsonb("diagnostic_answers").$type<Record<string, unknown>>(),
  bio: text("bio"),
  githubUrl: text("github_url"),
  linkedinUrl: text("linkedin_url"),
  portfolioUrl: text("portfolio_url"),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  graduationYear: integer("graduation_year").default(2027),
  gpa: text("gpa").default("3.90"),
  city: text("city").default("Dhaka"),
  country: text("country").default("Bangladesh"),
  phone: text("phone"),
  skills: jsonb("skills").$type<string[]>().default([]),
  isPublic: boolean("is_public").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const mentorProfiles = pgTable("mentor_profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  headline: text("headline"),
  expertise: jsonb("expertise").$type<string[]>().default([]),
  skills: jsonb("skills").$type<string[]>().default([]),
  technologies: jsonb("technologies").$type<string[]>().default([]),
  yearsOfExperience: integer("years_of_experience").default(1),
  bio: text("bio"),
  company: text("company"),
  companyOrUniversity: text("company_or_university"),
  hourlyRate: integer("hourly_rate").default(0),
  rating: text("rating").default("5.0"),
  reviewCount: integer("review_count").default(0),
  isApproved: boolean("is_approved").notNull().default(false),
  availabilityStatus: text("availability_status").default("available"), // 'available' | 'busy' | 'offline'
  meetingLink: text("meeting_link"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ==========================================
// 3. LEARNING MANAGEMENT (Tracks, Courses, Modules, Lessons)
// ==========================================

export const tracks = pgTable("tracks", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  icon: text("icon").default("Code"),
  orderIndex: integer("order_index").notNull().default(0),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const courses = pgTable("courses", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  category: text("category").notNull().default("Software Engineering"),
  difficulty: text("difficulty").notNull().default("beginner"), // 'beginner' | 'intermediate' | 'advanced'
  trackId: text("track_id").references(() => tracks.id, { onDelete: "set null" }),
  thumbnailUrl: text("thumbnail_url"),
  instructorId: text("instructor_id").references(() => users.id, { onDelete: "set null" }),
  instructorName: text("instructor_name").default("Senior Faculty"),
  durationHours: integer("duration_hours").default(10),
  prerequisites: jsonb("prerequisites").$type<string[]>().default([]),
  learningOutcomes: jsonb("learning_outcomes").$type<string[]>().default([]),
  isPublished: boolean("is_published").notNull().default(false),
  isFeatured: boolean("is_featured").notNull().default(false),
  requiredTier: text("required_tier").notNull().default("free"), // 'free' | 'pro' | 'institution'
  status: text("status").notNull().default("published"), // 'draft' | 'published' | 'archived'
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const modules = pgTable("modules", {
  id: text("id").primaryKey(),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  orderIndex: integer("order_index").notNull().default(0),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const lessons = pgTable("lessons", {
  id: text("id").primaryKey(),
  moduleId: text("module_id").notNull().references(() => modules.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  lessonType: text("lesson_type").notNull().default("video"), // 'video' | 'reading' | 'quiz' | 'coding_lab'
  youtubeVideoId: text("youtube_video_id"),
  durationMinutes: integer("duration_minutes").default(15),
  orderIndex: integer("order_index").notNull().default(0),
  contentMarkdown: text("content_markdown"),
  starterCode: text("starter_code"),
  solutionCode: text("solution_code"),
  testCases: jsonb("test_cases").$type<Array<{ id: string; name: string; input: string; expected: string }>>().default([]),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const learningResources = pgTable("learning_resources", {
  id: text("id").primaryKey(),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  resourceType: text("resource_type").default("documentation"), // 'documentation' | 'github' | 'slides'
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const enrollments = pgTable("enrollments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("active"), // 'active' | 'completed' | 'dropped'
  progressPercent: integer("progress_percent").notNull().default(0),
  enrolledAt: timestamp("enrolled_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  uniqueIndex("user_course_enrollment_idx").on(table.userId, table.courseId),
]);

export const lessonProgress = pgTable("lesson_progress", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  isCompleted: boolean("is_completed").notNull().default(false),
  watchTimeSeconds: integer("watch_time_seconds").default(0),
  completedAt: timestamp("completed_at"),
}, (table) => [
  uniqueIndex("user_lesson_progress_idx").on(table.userId, table.lessonId),
]);

// ==========================================
// 4. ASSESSMENTS & QUIZZES
// ==========================================

export const assessments = pgTable("assessments", {
  id: text("id").primaryKey(),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
  courseId: text("course_id").references(() => courses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  assessmentType: text("assessment_type").notNull().default("quiz"), // 'quiz' | 'assignment'
  rubrics: jsonb("rubrics").$type<Array<{ id: string; criterion?: string; title?: string; maxPoints: number; description?: string }>>().default([]),
  passingScore: integer("passing_score").default(70),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const assessmentQuestions = pgTable("assessment_questions", {
  id: text("id").primaryKey(),
  assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  questionText: text("question_text").notNull(),
  options: jsonb("options").$type<{ id: number; text: string }[]>().notNull(),
  correctOptionIndex: integer("correct_option_index").notNull(),
  explanation: text("explanation"),
  orderIndex: integer("order_index").notNull().default(0),
});

export const assessmentAttempts = pgTable("assessment_attempts", {
  id: text("id").primaryKey(),
  assessmentId: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  score: integer("score").notNull(),
  passed: boolean("passed").notNull(),
  answers: jsonb("answers").$type<Record<string, number>>(),
  attemptedAt: timestamp("attempted_at").notNull().defaultNow(),
});

// ==========================================
// 5. PROJECT-BASED LEARNING
// ==========================================

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  difficulty: text("difficulty").notNull().default("intermediate"), // 'beginner' | 'intermediate' | 'advanced'
  technologies: jsonb("technologies").$type<string[]>().default([]),
  learningObjectives: jsonb("learning_outcomes").$type<string[]>().default([]),
  instructionsMarkdown: text("instructions_markdown"),
  starterRepoUrl: text("starter_repo_url"),
  estimatedHours: integer("estimated_hours").default(20),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const projectMilestones = pgTable("project_milestones", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  orderIndex: integer("order_index").notNull().default(0),
  requirements: jsonb("requirements").$type<string[]>().default([]),
});

export const projectEnrollments = pgTable("project_enrollments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("in_progress"), // 'in_progress' | 'submitted' | 'completed'
  currentMilestone: integer("current_milestone").notNull().default(1),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
}, (table) => [
  uniqueIndex("user_project_enrollment_idx").on(table.userId, table.projectId),
]);

export const projectSubmissions = pgTable("project_submissions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  githubRepoUrl: text("github_repo_url").notNull(),
  liveDemoUrl: text("live_demo_url"),
  notes: text("notes"),
  status: text("status").notNull().default("pending_review"), // 'pending_review' | 'reviewed' | 'needs_changes'
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const projectReviews = pgTable("project_reviews", {
  id: text("id").primaryKey(),
  submissionId: text("submission_id").notNull().references(() => projectSubmissions.id, { onDelete: "cascade" }),
  reviewerId: text("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  score: integer("score").notNull(), // 0-100
  feedbackMarkdown: text("feedback_markdown").notNull(),
  criteriaScores: jsonb("criteria_scores").$type<Record<string, number>>(),
  status: text("status").notNull().default("approved"), // 'approved' | 'changes_requested'
  reviewedAt: timestamp("reviewed_at").notNull().defaultNow(),
});

// ==========================================
// 6. AI CONVERSATIONS & REVIEWS
// ==========================================

export interface AIMessageCitation {
  documentId?: string;
  slug?: string;
  title?: string;
  sourceType?: string;
  excerpt?: string;
  score?: number;
}

export interface AIMessageTraceEvent {
  node: string;
  action: string;
  detail?: string;
  timestamp?: string;
}

export interface AIMessageMetadata {
  provider?: string;
  model?: string;
  isDemo?: boolean;
  keySource?: "platform" | "byok";
  citations?: AIMessageCitation[];
  traceEvents?: AIMessageTraceEvent[];
  intent?: string;
  selectedAgent?: string;
  feedback?: "liked" | "disliked" | null;
  pageContext?: {
    route?: string;
    courseTitle?: string;
    lessonTitle?: string;
  };
}

export const aiConversations = pgTable("ai_conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New Conversation"),
  mode: text("mode").notNull().default("standard"), // 'standard' | 'agent'
  contextTitle: text("context_title"),
  courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const aiMessages = pgTable("ai_messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // 'user' | 'assistant' | 'system'
  content: text("content").notNull(),
  metadata: jsonb("metadata").$type<AIMessageMetadata>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiCodeReviews = pgTable("ai_code_reviews", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  language: text("language").notNull().default("typescript"),
  codeSnippet: text("code_snippet").notNull(),
  summary: text("summary").notNull(),
  findings: jsonb("findings").$type<{ category: string; severity: "info" | "warning" | "critical"; message: string }[]>().default([]),
  suggestions: jsonb("suggestions").$type<string[]>().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiSessionMemories = pgTable("ai_session_memories", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id")
    .notNull()
    .unique()
    .references(() => aiConversations.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  summaryText: text("summary_text").notNull(),
  condensedTurnsCount: integer("condensed_turns_count").notNull().default(0),
  tokenEstimate: integer("token_estimate").notNull().default(0),
  lastCondensedMessageId: text("last_condensed_message_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const userAiKeys = pgTable(
  "user_ai_keys",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // 'gemini' | 'openai' | 'anthropic' | 'deepseek' | 'kimi'
    encryptedKey: text("encrypted_key").notNull(),
    iv: text("iv").notNull(),
    authTag: text("auth_tag").notNull(),
    keyHint: text("key_hint").notNull(),
    preferredModel: text("preferred_model"),
    isActive: boolean("is_active").notNull().default(false),
    lastTestedAt: timestamp("last_tested_at"),
    lastTestStatus: text("last_test_status"), // 'valid' | 'invalid'
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_ai_keys_user_provider_idx").on(table.userId, table.provider),
  ]
);

export const aiUsageLogs = pgTable("ai_usage_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  conversationId: text("conversation_id").references(() => aiConversations.id, { onDelete: "set null" }),
  provider: text("provider").notNull(), // 'gemini' | 'claude' | 'openai' | 'deepseek' | 'kimi' | 'ollama' | 'demo'
  model: text("model").notNull(),
  routingReason: text("routing_reason").notNull(),
  complexity: text("complexity").notNull().default("simple"), // 'simple' | 'complex'
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  cachedTokens: integer("cached_tokens").notNull().default(0),
  dedupedChunksCount: integer("deduped_chunks_count").notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  fallbackUsed: boolean("fallback_used").notNull().default(false),
  cacheHit: boolean("cache_hit").notNull().default(false),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 6.5 HYBRID RAG KNOWLEDGE BASE
// ==========================================

export const ragDocuments = pgTable(
  "rag_documents",
  {
    id: text("id").primaryKey(),
    sourceType: text("source_type").notNull(), // 'course' | 'lesson' | 'article' | 'manual' | 'documentation'
    sourceId: text("source_id").notNull(),
    courseId: text("course_id").references(() => courses.id, { onDelete: "cascade" }),
    lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sourceUrl: text("source_url"),
    contentHash: text("content_hash").notNull(),
    chunkStrategy: text("chunk_strategy").notNull().default("semantic"), // 'fixed' | 'semantic'
    chunkCount: integer("chunk_count").notNull().default(0),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("rag_documents_source_uidx").on(table.sourceType, table.sourceId)]
);

export const ragChunks = pgTable("rag_chunks", {
  id: text("id").primaryKey(),
  documentId: text("document_id")
    .notNull()
    .references(() => ragDocuments.id, { onDelete: "cascade" }),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  chunkStrategy: text("chunk_strategy").notNull().default("semantic"), // 'fixed' | 'semantic'
  tokenCount: integer("token_count").notNull().default(0),
  embeddingJson: jsonb("embedding_json").$type<number[]>().notNull(),
  embeddingDim: integer("embedding_dim").notNull().default(768),
  embeddingProvider: text("embedding_provider").notNull().default("lexical-hash"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiEvalRuns = pgTable("ai_eval_runs", {
  id: text("id").primaryKey(),
  runLabel: text("run_label").notNull(),
  datasetVersion: text("dataset_version").notNull().default("1.0.0"),
  retrievalMode: text("retrieval_mode").notNull(), // 'naive' | 'hybrid'
  judgeProvider: text("judge_provider").notNull(),
  judgeModel: text("judge_model").notNull(),
  recallAt3: real("recall_at_3").notNull().default(0),
  recallAt5: real("recall_at_5").notNull().default(0),
  mrr: real("mrr").notNull().default(0),
  avgFaithfulness: real("avg_faithfulness"),
  avgTechnicalCorrectness: real("avg_technical_correctness"),
  avgPedagogicalClarity: real("avg_pedagogical_clarity"),
  avgLatencyMs: integer("avg_latency_ms").notNull().default(0),
  casesTotal: integer("cases_total").notNull().default(0),
  casesPassed: integer("cases_passed").notNull().default(0),
  detailsJson: jsonb("details_json").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 7. MENTORSHIP WORKFLOW
// ==========================================

export const mentorshipRequests = pgTable("mentorship_requests", {
  id: text("id").primaryKey(),
  studentId: text("student_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mentorId: text("mentor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull().default("pending"), // 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled'
  scheduledAt: timestamp("scheduled_at"),
  meetingUrl: text("meeting_url"),
  mentorNotes: text("mentor_notes"),
  studentFeedback: text("student_feedback"),
  rating: integer("rating"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ==========================================
// 8. CAREER & PORTFOLIO
// ==========================================

export const portfolioItems = pgTable("portfolio_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  projectUrl: text("project_url"),
  githubUrl: text("github_url"),
  techStack: jsonb("tech_stack").$type<string[]>().default([]),
  featured: boolean("featured").notNull().default(false),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 9. AUDIT LOGS & NOTIFICATIONS
// ==========================================

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  actorName: text("actor_name").default("System"),
  actorRole: text("actor_role").default("admin"),
  actionType: text("action_type").notNull(), // 'USER_SUSPENDED' | 'MENTOR_APPROVED' | 'COURSE_PUBLISHED' | etc.
  action: text("action"),
  targetId: text("target_id"),
  targetType: text("target_type"),
  details: jsonb("details").$type<string | Record<string, unknown>>(),
  ipAddress: text("ip_address"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  type: text("type").notNull().default("info"), // 'info' | 'success' | 'warning' | 'alert'
  linkUrl: text("link_url"),
  link: text("link"),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 9.5 WORKSPACE TABLES (Notes, Bookmarks, Discussions)
// ==========================================

export const workspaceNotes = pgTable("workspace_notes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  timestampSeconds: integer("timestamp_seconds"),
  title: text("title").notNull(),
  content: text("content").notNull(),
  tags: jsonb("tags").$type<string[]>().default([]),
  isPinned: boolean("is_pinned").notNull().default(false),
  isShared: boolean("is_shared").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workspaceBookmarks = pgTable("workspace_bookmarks", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  timestampSeconds: integer("timestamp_seconds"),
  note: text("note"),
  codeSnippet: text("code_snippet"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const workspaceDiscussions = pgTable("workspace_discussions", {
  id: text("id").primaryKey(),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  upvotes: integer("upvotes").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workspaceDiscussionReplies = pgTable("workspace_discussion_replies", {
  id: text("id").primaryKey(),
  discussionId: text("discussion_id").notNull().references(() => workspaceDiscussions.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  content: text("content").notNull(),
  upvotes: integer("upvotes").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 9.6 PLATFORM GOVERNANCE, MENTOR SUCCESS, CAREER & AUTOMATION
// ==========================================

export const organizations = pgTable("organizations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull().default("university"), // 'university' | 'corporate' | 'bootcamp' | 'research_lab'
  domain: text("domain"),
  contactEmail: text("contact_email"),
  city: text("city").default("Dhaka"),
  memberCount: integer("member_count").notNull().default(0),
  activeSeats: integer("active_seats").notNull().default(100),
  status: text("status").notNull().default("active"), // 'active' | 'pending' | 'suspended'
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const moderationReports = pgTable("moderation_reports", {
  id: text("id").primaryKey(),
  targetType: text("target_type").notNull(), // 'discussion' | 'reply' | 'project' | 'submission' | 'user'
  targetId: text("target_id").notNull(),
  targetTitle: text("target_title").notNull(),
  contentExcerpt: text("content_excerpt"),
  reportedUserId: text("reported_user_id").references(() => users.id, { onDelete: "set null" }),
  reportedUserName: text("reported_user_name"),
  reporterId: text("reporter_id").references(() => users.id, { onDelete: "set null" }),
  reporterName: text("reporter_name"),
  reason: text("reason").notNull(),
  severity: text("severity").notNull().default("medium"), // 'low' | 'medium' | 'high'
  status: text("status").notNull().default("pending"), // 'pending' | 'approved' | 'hidden' | 'warned' | 'dismissed'
  moderatorId: text("moderator_id").references(() => users.id, { onDelete: "set null" }),
  moderatorNotes: text("moderator_notes"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const featureFlags = pgTable("feature_flags", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(false),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const directMessages = pgTable("direct_messages", {
  id: text("id").primaryKey(),
  threadId: text("thread_id").notNull(),
  senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  senderName: text("sender_name").notNull(),
  senderRole: text("sender_role").notNull().default("student"),
  recipientId: text("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  recipientName: text("recipient_name").notNull(),
  content: text("content").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const officeHourSessions = pgTable("office_hour_sessions", {
  id: text("id").primaryKey(),
  mentorId: text("mentor_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mentorName: text("mentor_name").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  topic: text("topic").notNull().default("Architecture & Code Review"),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  meetingUrl: text("meeting_url").default("https://meet.qbitx.edu/office-hours"),
  maxSeats: integer("max_seats").notNull().default(1),
  status: text("status").notNull().default("available"), // 'available' | 'booked' | 'completed' | 'cancelled'
  bookedByStudentId: text("booked_by_student_id").references(() => users.id, { onDelete: "set null" }),
  bookedByStudentName: text("booked_by_student_name"),
  notes: text("notes"),
  reminderSentAt: timestamp("reminder_sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const certificates = pgTable("certificates", {
  id: text("id").primaryKey(),
  verificationCode: text("verification_code").notNull().unique(),
  studentId: text("student_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  studentName: text("student_name").notNull(),
  courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
  projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  category: text("category").notNull().default("Track Verification"),
  grade: text("grade").notNull().default("Distinction (94%)"),
  skillsVerified: jsonb("skills_verified").$type<string[]>().default([]),
  issuerId: text("issuer_id").references(() => users.id, { onDelete: "set null" }),
  issuerName: text("issuer_name").notNull().default("Dr. Rafiqul Islam"),
  status: text("status").notNull().default("pending"), // 'pending' | 'issued' | 'revoked'
  issuedAt: timestamp("issued_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const announcements = pgTable("announcements", {
  id: text("id").primaryKey(),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role").notNull().default("mentor"),
  courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  priority: text("priority").notNull().default("normal"), // 'low' | 'normal' | 'high' | 'urgent'
  audience: text("audience").notNull().default("students"), // 'all' | 'students' | 'mentors' | 'cohort'
  isPinned: boolean("is_pinned").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const capstoneTeams = pgTable("capstone_teams", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
  projectTitle: text("project_title").notNull(),
  mentorId: text("mentor_id").references(() => users.id, { onDelete: "set null" }),
  cohort: text("cohort").notNull().default("QbitX-2026-Dhaka"),
  members: jsonb("members").$type<Array<{ userId?: string; name: string; role: string; avatar?: string }>>().default([]),
  progressPercent: integer("progress_percent").notNull().default(0),
  sprintStage: text("sprint_stage").notNull().default("Implementation"),
  status: text("status").notNull().default("on_track"), // 'on_track' | 'at_risk' | 'blocked' | 'completed'
  repoUrl: text("repo_url"),
  lastActivityAt: timestamp("last_activity_at").notNull().defaultNow(),
  mentorFeedback: text("mentor_feedback"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const supportTickets = pgTable("support_tickets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  userName: text("user_name").notNull(),
  subject: text("subject").notNull(),
  category: text("category").notNull().default("Technical Help"),
  priority: text("priority").notNull().default("normal"), // 'low' | 'normal' | 'high' | 'urgent'
  description: text("description").notNull(),
  preferredSlot: text("preferred_slot"),
  status: text("status").notNull().default("open"), // 'open' | 'in_progress' | 'resolved' | 'closed'
  assignedToId: text("assigned_to_id").references(() => users.id, { onDelete: "set null" }),
  resolutionNote: text("resolution_note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const careerGoals = pgTable("career_goals", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull(),
  targetRole: text("target_role").notNull(),
  milestoneTitle: text("milestone_title").notNull(),
  category: text("category").notNull().default("Technical"),
  status: text("status").notNull().default("not_started"), // 'not_started' | 'in_progress' | 'completed'
  progressPercent: integer("progress_percent").notNull().default(0),
  targetDate: text("target_date"),
  notes: text("notes"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const skillAssessments = pgTable("skill_assessments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  skillName: text("skill_name").notNull(),
  category: text("category").notNull().default("Engineering"),
  score: integer("score").notNull().default(70),
  targetScore: integer("target_score").notNull().default(90),
  endorsedBy: text("endorsed_by"),
  verifiedSource: text("verified_source"),
  verificationStatus: text("verification_status").notNull().default("self_assessed"), // 'self_assessed' | 'quiz_verified' | 'project_verified' | 'mentor_endorsed'
  evidenceSummary: text("evidence_summary"),
  lastVerifiedAt: timestamp("last_verified_at"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const internshipApplications = pgTable("internship_applications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  company: text("company").notNull(),
  roleTitle: text("role_title").notNull(),
  location: text("location").default("Dhaka / Remote"),
  compensation: text("compensation"),
  status: text("status").notNull().default("saved"), // 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected'
  matchScore: integer("match_score").default(85),
  appliedAt: timestamp("applied_at"),
  notes: text("notes"),
  jobUrl: text("job_url"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const githubConnections = pgTable("github_connections", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  githubUsername: text("github_username").notNull(),
  avatarUrl: text("avatar_url"),
  profileUrl: text("profile_url"),
  bio: text("bio"),
  publicRepos: integer("public_repos").notNull().default(0),
  followers: integer("followers").notNull().default(0),
  totalStars: integer("total_stars").notNull().default(0),
  topLanguages: jsonb("top_languages").$type<Array<{ name: string; count: number; percentage: number }>>().default([]),
  cachedRepos: jsonb("cached_repos").$type<Array<{ id: string; name: string; fullName: string; description: string | null; htmlUrl: string; language: string | null; stars: number; forks: number; updatedAt: string; topics?: string[] }>>().default([]),
  importedRepoIds: jsonb("imported_repo_ids").$type<string[]>().default([]),
  lastSyncedAt: timestamp("last_synced_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const studentInterventions = pgTable("student_interventions", {
  id: text("id").primaryKey(),
  studentId: text("student_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  studentName: text("student_name").notNull(),
  mentorId: text("mentor_id").references(() => users.id, { onDelete: "set null" }),
  riskLevel: text("risk_level").notNull().default("medium"), // 'low' | 'medium' | 'high'
  reason: text("reason").notNull(),
  actionTaken: text("action_taken").notNull(),
  status: text("status").notNull().default("sent"), // 'open' | 'sent' | 'acknowledged' | 'resolved'
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const automationRules = pgTable("automation_rules", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  eventType: text("event_type").notNull(),
  conditionLabel: text("condition_label").notNull().default("Always on match"),
  actionLabel: text("action_label").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  runCount: integer("run_count").notNull().default(0),
  lastTriggeredAt: timestamp("last_triggered_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const automationJobs = pgTable("automation_jobs", {
  id: text("id").primaryKey(),
  ruleId: text("rule_id").references(() => automationRules.id, { onDelete: "set null" }),
  ruleName: text("rule_name").notNull(),
  eventType: text("event_type").notNull(),
  targetUserId: text("target_user_id").references(() => users.id, { onDelete: "set null" }),
  targetType: text("target_type"),
  targetId: text("target_id"),
  status: text("status").notNull().default("completed"), // 'queued' | 'running' | 'completed' | 'failed'
  payload: jsonb("payload").$type<Record<string, unknown>>(),
  resultSummary: text("result_summary"),
  attempts: integer("attempts").notNull().default(1),
  scheduledAt: timestamp("scheduled_at").notNull().defaultNow(),
  executedAt: timestamp("executed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const automationLogs = pgTable("automation_logs", {
  id: text("id").primaryKey(),
  jobId: text("job_id").references(() => automationJobs.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  status: text("status").notNull().default("success"),
  details: text("details").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const learningEvents = pgTable("learning_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  durationSeconds: integer("duration_seconds").default(0),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 9.7 COMMUNITY GUILDS, WORKSPACE CODE, INTERVIEWS, RESUMES & UPLOADS
// ==========================================

export const guilds = pgTable("guilds", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  captainId: text("captain_id").references(() => users.id, { onDelete: "set null" }),
  captainName: text("captain_name").notNull().default("Senior Faculty"),
  weeklyEvent: text("weekly_event").notNull(),
  iconName: text("icon_name").notNull().default("Compass"),
  gradient: text("gradient").notNull().default("from-sky-500 to-cyan-600"),
  memberCount: integer("member_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const guildMembers = pgTable("guild_members", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guilds.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("member"), // 'member' | 'captain'
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("guild_user_membership_idx").on(table.guildId, table.userId),
]);

export const guildPosts = pgTable("guild_posts", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull().references(() => guilds.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  authorRole: text("author_role").notNull().default("student"),
  title: text("title").notNull(),
  content: text("content").notNull(),
  replyCount: integer("reply_count").notNull().default(0),
  isReported: boolean("is_reported").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const guildReplies = pgTable("guild_replies", {
  id: text("id").primaryKey(),
  postId: text("post_id").notNull().references(() => guildPosts.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  authorName: text("author_name").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const familyCheckins = pgTable("family_checkins", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  userName: text("user_name").notNull(),
  track: text("track").notNull().default("Full-Stack Web & AI Engineering"),
  message: text("message").notNull(),
  mood: text("mood").notNull().default("focused"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const codeSubmissions = pgTable("code_submissions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  courseId: text("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  language: text("language").notNull().default("javascript"),
  code: text("code").notNull(),
  passed: boolean("passed").notNull().default(false),
  testsPassed: integer("tests_passed").notNull().default(0),
  testsTotal: integer("tests_total").notNull().default(0),
  stdout: text("stdout"),
  aiReviewSummary: text("ai_review_summary"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("user_lesson_code_draft_idx").on(table.userId, table.lessonId),
]);

export const mockInterviews = pgTable("mock_interviews", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  roleTrack: text("role_track").notNull(), // 'Frontend' | 'Backend' | 'Full-Stack' | 'AI/ML'
  promptText: text("prompt_text").notNull(),
  answerText: text("answer_text").notNull(),
  score: integer("score").notNull(),
  strengths: jsonb("strengths").$type<string[]>().default([]),
  improvements: jsonb("improvements").$type<string[]>().default([]),
  feedback: text("feedback").notNull(),
  modelUsed: text("model_used").notNull().default("DemoAIProvider"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const resumeProfiles = pgTable("resume_profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  template: text("template").notNull().default("software_engineer"),
  headline: text("headline"),
  summary: text("summary"),
  experienceJson: jsonb("experience_json").$type<Array<{ id: string; role: string; company: string; period: string; highlights: string }>>().default([]),
  educationJson: jsonb("education_json").$type<Array<{ id: string; degree: string; institution: string; period: string; gpa?: string }>>().default([]),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const uploadedAssets = pgTable("uploaded_assets", {
  id: text("id").primaryKey(),
  uploaderId: text("uploader_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  url: text("url").notNull(),
  category: text("category").notNull().default("Uploads"),
  courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 19. MONETIZATION, BILLING & ENTITLEMENTS (PHASE 4)
// ==========================================

export interface PlanEntitlements {
  aiMessagesPerDay: number;
  mockInterviewsPerMonth: number;
  maxTeamSeats: number;
  premiumTracks: boolean;
  latexCvExport: boolean;
  codeReviewUnlimited: boolean;
}

export const subscriptionPlans = pgTable("subscription_plans", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(), // 'free' | 'pro' | 'institution'
  name: text("name").notNull(),
  tagline: text("tagline").notNull(),
  priceCents: integer("price_cents").notNull().default(0),
  currency: text("currency").notNull().default("usd"),
  interval: text("interval").notNull().default("month"), // 'month' | 'year'
  features: jsonb("features").$type<string[]>().notNull().default([]),
  entitlements: jsonb("entitlements").$type<PlanEntitlements>().notNull(),
  stripePriceId: text("stripe_price_id"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const userSubscriptions = pgTable("user_subscriptions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  planId: text("plan_id").notNull().references(() => subscriptionPlans.id, { onDelete: "restrict" }),
  planSlug: text("plan_slug").notNull(),
  status: text("status").notNull().default("active"), // 'active' | 'trialing' | 'canceled' | 'past_due'
  provider: text("provider").notNull().default("demo"), // 'stripe' | 'demo'
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  currentPeriodStart: timestamp("current_period_start").notNull().defaultNow(),
  currentPeriodEnd: timestamp("current_period_end").notNull(),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  canceledAt: timestamp("canceled_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const billingInvoices = pgTable("billing_invoices", {
  id: text("id").primaryKey(),
  invoiceNumber: text("invoice_number").notNull().unique(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  subscriptionId: text("subscription_id").references(() => userSubscriptions.id, { onDelete: "set null" }),
  planSlug: text("plan_slug").notNull(),
  amountCents: integer("amount_cents").notNull().default(0),
  currency: text("currency").notNull().default("usd"),
  status: text("status").notNull().default("paid"), // 'paid' | 'open' | 'void'
  provider: text("provider").notNull().default("demo"), // 'stripe' | 'demo'
  externalInvoiceId: text("external_invoice_id"),
  hostedUrl: text("hosted_url"),
  description: text("description").notNull(),
  issuedAt: timestamp("issued_at").notNull().defaultNow(),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(),
  externalEventId: text("external_event_id").notNull().unique(),
  provider: text("provider").notNull().default("demo"), // 'stripe' | 'demo'
  eventType: text("event_type").notNull(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  payload: jsonb("payload").$type<Record<string, unknown>>().default({}),
  processedAt: timestamp("processed_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 20. SCHEDULED CRON & MAINTENANCE RUNS (v1.6.0)
// ==========================================

export const cronRuns = pgTable("cron_runs", {
  id: text("id").primaryKey(),
  jobName: text("job_name").notNull().default("platform-maintenance"),
  triggerSource: text("trigger_source").notNull().default("cron"), // 'cron' | 'admin'
  status: text("status").notNull().default("completed"), // 'completed' | 'failed'
  processedJobs: integer("processed_jobs").notNull().default(0),
  interventionsCreated: integer("interventions_created").notNull().default(0),
  remindersSent: integer("reminders_sent").notNull().default(0),
  tokensPruned: integer("tokens_pruned").notNull().default(0),
  summary: text("summary").notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().default({}),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at").notNull().defaultNow(),
});

// ==========================================
// 21. CONNECTED CAREER JOURNEY, MILESTONES & TEAMS (v1.7.0)
// ==========================================

export const careerRoleBlueprints = pgTable("career_role_blueprints", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  trackSlug: text("track_slug").notNull(),
  requiredSkills: jsonb("required_skills")
    .$type<Array<{ name: string; category: string; targetScore: number; courseId?: string; projectId?: string }>>()
    .default([]),
  academicPrerequisites: jsonb("academic_prerequisites")
    .$type<Array<{ subject: string; industryBridge: string }>>()
    .default([]),
  recommendedCourseIds: jsonb("recommended_course_ids").$type<string[]>().default([]),
  recommendedProjectIds: jsonb("recommended_project_ids").$type<string[]>().default([]),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const studentMilestoneProgress = pgTable(
  "student_milestone_progress",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: text("milestone_id")
      .notNull()
      .references(() => projectMilestones.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("not_started"), // 'not_started' | 'in_progress' | 'submitted' | 'approved' | 'changes_requested'
    checklistCompleted: jsonb("checklist_completed").$type<string[]>().default([]),
    prUrl: text("pr_url"),
    submissionNotes: text("submission_notes"),
    mentorFeedback: text("mentor_feedback"),
    reviewedBy: text("reviewed_by"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("user_project_milestone_idx").on(table.userId, table.milestoneId)]
);

export const capstoneTeamMembers = pgTable(
  "capstone_team_members",
  {
    id: text("id").primaryKey(),
    teamId: text("team_id")
      .notNull()
      .references(() => capstoneTeams.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("Developer"),
    joinedAt: timestamp("joined_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("capstone_team_member_idx").on(table.teamId, table.userId)]
);

export const capstoneTeamTasks = pgTable("capstone_team_tasks", {
  id: text("id").primaryKey(),
  teamId: text("team_id")
    .notNull()
    .references(() => capstoneTeams.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status").notNull().default("todo"), // 'todo' | 'in_progress' | 'in_review' | 'done'
  assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
  assigneeName: text("assignee_name"),
  prUrl: text("pr_url"),
  milestoneTag: text("milestone_tag"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const peerReviews = pgTable("peer_reviews", {
  id: text("id").primaryKey(),
  teamId: text("team_id")
    .notNull()
    .references(() => capstoneTeams.id, { onDelete: "cascade" }),
  taskId: text("task_id").references(() => capstoneTeamTasks.id, { onDelete: "set null" }),
  reviewerId: text("reviewer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reviewerName: text("reviewer_name").notNull(),
  targetSubmissionUrl: text("target_submission_url"),
  rating: integer("rating").notNull().default(5),
  comment: text("comment").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==========================================
// 10. RELATIONS DEFINITIONS
// ==========================================

export const usersRelations = relations(users, ({ one, many }) => ({
  studentProfile: one(studentProfiles, {
    fields: [users.id],
    references: [studentProfiles.userId],
  }),
  mentorProfile: one(mentorProfiles, {
    fields: [users.id],
    references: [mentorProfiles.userId],
  }),
  enrollments: many(enrollments),
  lessonProgress: many(lessonProgress),
  projectSubmissions: many(projectSubmissions),
  notifications: many(notifications),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  track: one(tracks, {
    fields: [courses.trackId],
    references: [tracks.id],
  }),
  instructor: one(users, {
    fields: [courses.instructorId],
    references: [users.id],
  }),
  modules: many(modules),
  lessons: many(lessons),
  enrollments: many(enrollments),
}));

export const modulesRelations = relations(modules, ({ one, many }) => ({
  course: one(courses, {
    fields: [modules.courseId],
    references: [courses.id],
  }),
  lessons: many(lessons),
}));

export const lessonsRelations = relations(lessons, ({ one, many }) => ({
  module: one(modules, {
    fields: [lessons.moduleId],
    references: [modules.id],
  }),
  course: one(courses, {
    fields: [lessons.courseId],
    references: [courses.id],
  }),
  resources: many(learningResources),
  progress: many(lessonProgress),
  assessments: many(assessments),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, {
    fields: [enrollments.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [enrollments.courseId],
    references: [courses.id],
  }),
}));

export const lessonProgressRelations = relations(lessonProgress, ({ one }) => ({
  user: one(users, {
    fields: [lessonProgress.userId],
    references: [users.id],
  }),
  lesson: one(lessons, {
    fields: [lessonProgress.lessonId],
    references: [lessons.id],
  }),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  milestones: many(projectMilestones),
  enrollments: many(projectEnrollments),
  submissions: many(projectSubmissions),
}));

export const ragDocumentsRelations = relations(ragDocuments, ({ one, many }) => ({
  course: one(courses, {
    fields: [ragDocuments.courseId],
    references: [courses.id],
  }),
  lesson: one(lessons, {
    fields: [ragDocuments.lessonId],
    references: [lessons.id],
  }),
  chunks: many(ragChunks),
}));

export const ragChunksRelations = relations(ragChunks, ({ one }) => ({
  document: one(ragDocuments, {
    fields: [ragChunks.documentId],
    references: [ragDocuments.id],
  }),
}));
