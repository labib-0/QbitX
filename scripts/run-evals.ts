import { closeDb } from "@/server/db";
import { ensureDbSchema } from "@/server/db/init";
import { seedCurriculumRag } from "@/lib/rag";
import { runEvaluationSuite } from "@/lib/evals";

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1];
  const limitArg = process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1];
  const retrievalOnly = process.argv.includes("--retrieval-only");

  const mode =
    modeArg === "naive" || modeArg === "hybrid" || modeArg === "both"
      ? modeArg
      : "both";
  const limit = limitArg ? Number(limitArg) : undefined;

  console.log(
    `[QbitX Eval] Starting evaluation (mode=${mode}, retrievalOnly=${retrievalOnly}${
      limit ? `, limit=${limit}` : ""
    })...`
  );

  await ensureDbSchema();
  const seeded = await seedCurriculumRag({ chunkStrategy: "semantic", force: false });
  if (seeded.ingestedCount > 0) {
    console.log(
      `[QbitX Eval] Synced RAG index (+${seeded.ingestedCount} new/updated documents).`
    );
  }

  const summaries = await runEvaluationSuite({
    mode,
    retrievalOnly,
    limit,
    persist: true,
  });

  console.log("\n=== QbitX AI Evaluation Comparison ===");
  const tableRows = summaries.map((s) => ({
    Mode: s.retrievalMode,
    "Recall@3": s.recallAt3.toFixed(4),
    "Recall@5": s.recallAt5.toFixed(4),
    MRR: s.mrr.toFixed(4),
    Passed: `${s.casesPassed}/${s.casesTotal}`,
    "Avg Latency": `${s.avgLatencyMs}ms`,
    Judge: s.judgeProvider,
    Faithfulness: s.avgFaithfulness !== null ? s.avgFaithfulness.toFixed(2) : "N/A",
    TechCorrect: s.avgTechnicalCorrectness !== null ? s.avgTechnicalCorrectness.toFixed(2) : "N/A",
    Clarity: s.avgPedagogicalClarity !== null ? s.avgPedagogicalClarity.toFixed(2) : "N/A",
  }));
  console.table(tableRows);
}

main()
  .catch((err) => {
    console.error("[QbitX Eval] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
