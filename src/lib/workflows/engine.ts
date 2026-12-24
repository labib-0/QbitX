import { EventBus } from "@/services/automation/EventBus";
import { dispatchAutomationEvent } from "@/services/automation/AutomationPersistence";
import { db, schema } from "@/server/db";
import { ingestDocument } from "@/lib/rag";
import type { EventPayload, PlatformWorkflowEventType } from "@/types/automation";
import { dispatchN8nWebhook } from "./n8n-client";
import { triggerTemporalWorkflow } from "./temporal-client";
import { triggerDagsterMaterialization } from "./dagster-client";

export interface WorkflowRuleDefinition {
  id: string;
  eventType: PlatformWorkflowEventType;
  description: string;
  condition: (event: EventPayload) => boolean;
  action: (event: EventPayload) => Promise<Record<string, unknown>>;
}

export interface WorkflowExecutionSummary {
  eventId: string;
  eventType: string;
  matchedRules: string[];
  skippedRules: string[];
  results: Array<{
    ruleId: string;
    status: "executed" | "skipped" | "failed";
    output?: Record<string, unknown>;
    error?: string;
  }>;
}

export class WorkflowEngine {
  private rules: WorkflowRuleDefinition[] = [];
  private executionResultsByEventId = new Map<string, WorkflowExecutionSummary["results"]>();
  private subscribed = false;

  constructor(options?: { registerDefaults?: boolean }) {
    if (options?.registerDefaults ?? true) {
      this.registerBuiltInRules();
    }
  }

  registerRule(rule: WorkflowRuleDefinition): void {
    const existingIdx = this.rules.findIndex((r) => r.id === rule.id);
    if (existingIdx >= 0) {
      this.rules[existingIdx] = rule;
    } else {
      this.rules.push(rule);
    }
  }

  listRules(): Array<{ id: string; eventType: PlatformWorkflowEventType; description: string }> {
    return this.rules.map((r) => ({
      id: r.id,
      eventType: r.eventType,
      description: r.description,
    }));
  }

  /**
   * Bind this WorkflowEngine instance onto the unified EventBus so any direct
   * EventBus.publish(...) invocation triggers matching Trigger-Condition-Action workflows.
   */
  attachToEventBus(): void {
    if (this.subscribed) return;
    EventBus.subscribe("*", async (event) => {
      const results = await this.handleEvent(event);
      this.executionResultsByEventId.set(event.eventId, results);
    });
    this.subscribed = true;
  }

  async emit(
    event: Omit<EventPayload, "eventId" | "timestamp">
  ): Promise<WorkflowExecutionSummary> {
    this.attachToEventBus();
    const published = await EventBus.publish(event);
    const results = this.executionResultsByEventId.get(published.eventId) || [];
    this.executionResultsByEventId.delete(published.eventId);

    return {
      eventId: published.eventId,
      eventType: published.eventType,
      matchedRules: results.filter((r) => r.status === "executed").map((r) => r.ruleId),
      skippedRules: results.filter((r) => r.status === "skipped").map((r) => r.ruleId),
      results,
    };
  }

  private async handleEvent(
    event: EventPayload
  ): Promise<WorkflowExecutionSummary["results"]> {
    const candidates = this.rules.filter((r) => r.eventType === event.eventType);
    const results: WorkflowExecutionSummary["results"] = [];

    for (const rule of candidates) {
      let conditionPassed = false;
      try {
        conditionPassed = Boolean(rule.condition(event));
      } catch {
        conditionPassed = false;
      }

      if (!conditionPassed) {
        results.push({ ruleId: rule.id, status: "skipped" });
        continue;
      }

      try {
        const output = await rule.action(event);
        results.push({ ruleId: rule.id, status: "executed", output });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Workflow action failed";
        await db
          .insert(schema.automationLogs)
          .values({
            id: `alog-wf-err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            eventType: event.eventType,
            actorId: null,
            action: `WORKFLOW_ERROR:${rule.id}`,
            status: "failed",
            details: msg,
          })
          .catch(() => undefined);
        results.push({ ruleId: rule.id, status: "failed", error: msg });
      }
    }

    return results;
  }

  private registerBuiltInRules(): void {
    // 1. lesson.completed -> evaluate XP/milestone condition -> award XP + notification + audit log
    this.registerRule({
      id: "builtin-lesson-completed",
      eventType: "lesson.completed",
      description: "Awards learner XP, emits completion notice, and logs automation audit trail.",
      condition: (evt) => Boolean(evt.targetId) && evt.data?.isCompleted !== false,
      action: async (evt) => {
        const jobs = await dispatchAutomationEvent({
          eventType: "lesson.completed",
          actorId: evt.actorId,
          targetUserId: (evt.data?.targetUserId as string | undefined) || evt.actorId,
          targetType: evt.targetType || "lesson",
          targetId: evt.targetId,
          payload: evt.data,
        });

        if (evt.actorId && evt.actorId !== "system") {
          await db
            .insert(schema.notifications)
            .values({
              id: `notif-les-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              userId: evt.actorId,
              title: "Lesson Completed (+25 XP)",
              message: `Great progress! Completed lesson ${evt.targetId || ""} and earned +25 XP.`,
              type: "success",
              linkUrl: evt.data?.courseId
                ? `/student/workspace?courseId=${String(evt.data.courseId)}`
                : "/student/dashboard",
              isRead: false,
            })
            .catch(() => undefined);
        }

        return { jobsCreated: jobs.length, xpAwarded: 25 };
      },
    });

    // 2. course.completed -> milestone notification + audit + HMAC-signed n8n webhook
    this.registerRule({
      id: "builtin-course-completed",
      eventType: "course.completed",
      description: "Issues course completion milestone, notifies student, and sends HMAC webhook to n8n.",
      condition: (evt) => Boolean(evt.targetId && evt.actorId),
      action: async (evt) => {
        const targetUserId = (evt.data?.targetUserId as string | undefined) || evt.actorId;
        const jobs = await dispatchAutomationEvent({
          eventType: "course.completed",
          actorId: evt.actorId,
          targetUserId,
          targetType: "course",
          targetId: evt.targetId,
          payload: evt.data,
        });

        if (targetUserId && targetUserId !== "system") {
          await db
            .insert(schema.notifications)
            .values({
              id: `notif-crs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              userId: targetUserId,
              title: "Course Milestone Achieved!",
              message: `Congratulations on completing 100% of course ${evt.targetId}! Your certificate readiness is updated.`,
              type: "achievement",
              linkUrl: "/student/dashboard",
              isRead: false,
            })
            .catch(() => undefined);
        }

        const n8n = await dispatchN8nWebhook({
          eventId: evt.eventId,
          eventType: "course.completed",
          payload: {
            userId: targetUserId,
            courseId: evt.targetId,
            ...(evt.data || {}),
          },
        });

        await db.insert(schema.automationLogs).values({
          id: `alog-crs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          jobId: jobs[0]?.id || null,
          eventType: "course.completed",
          actorId: evt.actorId && evt.actorId !== "system" ? evt.actorId : null,
          action: "COURSE_COMPLETION_DISPATCH",
          status: "success",
          details: `Course milestone issued; n8n webhook status=${n8n.status}`,
        });

        return { jobsCreated: jobs.length, n8nStatus: n8n.status };
      },
    });

    // 3. rag.document_updated -> Temporal/Dagster dispatch OR in-process fallback re-indexing
    this.registerRule({
      id: "builtin-rag-document-updated",
      eventType: "rag.document_updated",
      description: "Dispatches RAG re-indexing to Temporal/Dagster when active, else runs in-process fallback.",
      condition: (evt) => Boolean(evt.targetId || evt.data?.sourceId),
      action: async (evt) => {
        const sourceId = String(evt.data?.sourceId || evt.targetId || "");
        const temporal = await triggerTemporalWorkflow({
          workflowName: "ragBatchIndexWorkflow",
          input: {
            sourceId,
            courseId: evt.data?.courseId,
            lessonId: evt.data?.lessonId,
          },
        });

        const dagster = await triggerDagsterMaterialization([
          "raw_curriculum_docs",
          "semantic_chunks",
          "pgvector_embeddings",
        ]);

        let fallbackIndexed = false;
        if (!temporal.dispatched && !dagster.dispatched) {
          const inlineContent = evt.data?.content as string | undefined;
          const inlineTitle = evt.data?.title as string | undefined;
          if (inlineContent && inlineTitle) {
            await ingestDocument({
              sourceType:
                (evt.data?.sourceType as "course" | "lesson" | "article" | "manual" | "documentation") ||
                "manual",
              sourceId,
              title: inlineTitle,
              content: inlineContent,
              sourceUrl: (evt.data?.sourceUrl as string | undefined) || "/docs",
              force: true,
            });
            fallbackIndexed = true;
          }
        }

        const jobs = await dispatchAutomationEvent({
          eventType: "rag.document_updated",
          actorId: evt.actorId,
          targetType: "rag_document",
          targetId: sourceId,
          payload: {
            temporalMode: temporal.mode,
            dagsterMode: dagster.mode,
            fallbackIndexed,
          },
        });

        return {
          jobsCreated: jobs.length,
          temporalMode: temporal.mode,
          dagsterMode: dagster.mode,
          fallbackIndexed,
        };
      },
    });

    // 4. eval.completed -> audit trail + optional n8n summary dispatch
    this.registerRule({
      id: "builtin-eval-completed",
      eventType: "eval.completed",
      description: "Persists AI evaluation summary event and notifies n8n if configured.",
      condition: (evt) => Boolean(evt.data || evt.targetId),
      action: async (evt) => {
        const jobs = await dispatchAutomationEvent({
          eventType: "eval.completed",
          actorId: evt.actorId,
          targetType: "evaluation",
          targetId: evt.targetId || "latest-eval",
          payload: evt.data,
        });

        const n8n = await dispatchN8nWebhook({
          eventId: evt.eventId,
          eventType: "eval.completed",
          payload: evt.data || {},
        });

        return { jobsCreated: jobs.length, n8nStatus: n8n.status };
      },
    });
  }
}

export const workflowEngine = new WorkflowEngine();
workflowEngine.attachToEventBus();
