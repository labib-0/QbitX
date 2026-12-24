import path from "node:path";
import { NativeConnection, Worker } from "@temporalio/worker";
import * as activities from "./activities";

export const TEMPORAL_TASK_QUEUE = "qbitx-ai-tasks";

export async function runTemporalWorker() {
  const address = process.env.TEMPORAL_ADDRESS || "localhost:7233";
  const namespace = process.env.TEMPORAL_NAMESPACE || "default";

  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    namespace,
    taskQueue: TEMPORAL_TASK_QUEUE,
    workflowsPath: path.resolve(__dirname, "workflows.ts"),
    activities,
  });

  console.log(`[QbitX Temporal Worker] Listening on ${address} (queue=${TEMPORAL_TASK_QUEUE})`);
  await worker.run();
}

if (require.main === module) {
  runTemporalWorker().catch((err) => {
    console.error("[QbitX Temporal Worker] Fatal error:", err);
    process.exit(1);
  });
}
