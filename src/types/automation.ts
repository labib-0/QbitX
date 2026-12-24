/**
 * src/types/automation.ts
 * Automation Engine & Workflow System Models
 */

export type PlatformWorkflowEventType =
  | "lesson.completed"
  | "course.completed"
  | "assessment.passed"
  | "project.approved"
  | "student.inactive"
  | "rag.document_updated"
  | "eval.completed";

export type EventType =
  | PlatformWorkflowEventType
  | "USER_REGISTERED"
  | "STUDENT_ENROLLED"
  | "LESSON_STARTED"
  | "LESSON_COMPLETED"
  | "MODULE_COMPLETED"
  | "COURSE_COMPLETED"
  | "QUIZ_SUBMITTED"
  | "ASSIGNMENT_SUBMITTED"
  | "ASSIGNMENT_GRADED"
  | "PROJECT_APPROVED"
  | "CERTIFICATE_ISSUED"
  | "TEAM_CREATED"
  | "TEAM_UPDATED"
  | "MENTOR_ASSIGNED"
  | "ANNOUNCEMENT_PUBLISHED"
  | "BADGE_EARNED"
  | "XP_UPDATED"
  | "LOGIN"
  | "LOGOUT";

export interface EventPayload {
  eventId: string;
  eventType: EventType;
  actorId: string;
  actorRole: "student" | "mentor" | "admin" | "super_admin" | "system";
  targetId?: string;
  targetType?:
    | "course"
    | "module"
    | "lesson"
    | "assignment"
    | "certificate"
    | "team"
    | "user"
    | "rag_document"
    | "evaluation"
    | "project";
  timestamp: string;
  data?: Record<string, unknown>;
}

export interface WorkflowCondition {
  field: string;
  operator: "equals" | "not_equals" | "greater_than" | "less_than" | "contains";
  value: unknown;
}

export interface WorkflowAction {
  type:
    | "issue_certificate"
    | "award_xp"
    | "unlock_badge"
    | "send_notification"
    | "flag_at_risk"
    | "lock_assignment"
    | "log_audit"
    | "invoke_ai_hook";
  params: Record<string, unknown>;
}

export interface WorkflowRule {
  id: string;
  name: string;
  description: string;
  trigger: EventType;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  isEnabled: boolean;
  createdAt: string;
}

export interface JobScheduleSpec {
  id: string;
  name: string;
  frequency: "daily" | "weekly" | "monthly";
  lastRunAt?: string;
  nextRunAt?: string;
  status: "idle" | "running" | "failed" | "success";
}

export interface AutomationAuditLog {
  id: string;
  ruleId?: string;
  eventType: EventType;
  executionTimeMs: number;
  status: "success" | "failed" | "retried";
  retryCount: number;
  affectedEntityId?: string;
  details: string;
  timestamp: string;
}
