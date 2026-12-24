import express from "express";
import { Connection, WorkflowClient } from "@temporalio/client";
import { TEMPORAL_TASK_QUEUE } from "./worker";

export function startTemporalBridgeServer(port = Number(process.env.TEMPORAL_BRIDGE_PORT || 4100)) {
  const app = express();
  app.use(express.json());

  const address = process.env.TEMPORAL_ADDRESS || "localhost:7233";
  const namespace = process.env.TEMPORAL_NAMESPACE || "default";

  app.get("/health", async (_req, res) => {
    try {
      const conn = await Connection.connect({ address });
      await conn.close();
      res.json({ status: "ok", address, namespace, taskQueue: TEMPORAL_TASK_QUEUE });
    } catch (err) {
      res.status(503).json({
        status: "degraded",
        address,
        error: err instanceof Error ? err.message : "Temporal server unreachable",
      });
    }
  });

  app.post("/workflows/trigger", async (req, res) => {
    const { workflowName, workflowId, input } = req.body as {
      workflowName?: string;
      workflowId?: string;
      input?: Record<string, unknown>;
    };

    if (!workflowName) {
      res.status(400).json({ error: "workflowName is required" });
      return;
    }

    let conn: Connection | null = null;
    try {
      conn = await Connection.connect({ address });
      const client = new WorkflowClient({ connection: conn, namespace });
      const handle = await client.start(workflowName, {
        taskQueue: TEMPORAL_TASK_QUEUE,
        workflowId: workflowId || `qbitx-${workflowName}-${Date.now()}`,
        args: [input || {}],
      });

      res.json({
        ok: true,
        workflowId: handle.workflowId,
        runId: handle.firstExecutionRunId,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to start Temporal workflow",
      });
    } finally {
      if (conn) await conn.close().catch(() => undefined);
    }
  });

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`[QbitX Temporal Bridge] HTTP bridge listening on :${port}`);
  });

  return server;
}

if (require.main === module) {
  startTemporalBridgeServer();
}
