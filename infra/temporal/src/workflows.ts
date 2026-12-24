import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "./activities";

const {
  reindexCurriculumRagActivity,
  runScheduledEvalActivity,
  notifyWorkflowCompletionActivity,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: "2 minutes",
  retry: {
    maximumAttempts: 3,
    initialInterval: "2 seconds",
  },
});

export async function ragBatchIndexWorkflow(input: {
  sourceId?: string;
  courseId?: string;
  lessonId?: string;
  force?: boolean;
}) {
  const res = await reindexCurriculumRagActivity(input);
  await notifyWorkflowCompletionActivity({
    eventType: "rag.document_updated",
    targetId: input.sourceId || "curriculum-batch",
    data: { temporalResult: res },
  });
  return res;
}

export async function scheduledEvalWorkflow(input: { dataset?: string }) {
  const res = await runScheduledEvalActivity(input.dataset || "qbitx-golden.json");
  await notifyWorkflowCompletionActivity({
    eventType: "eval.completed",
    targetId: res.dataset,
    data: res,
  });
  return res;
}
