import { ensureDbSchema } from "@/server/db/init";
import { closeDb } from "@/server/db";
import { seedCurriculumRag } from "@/lib/rag";

async function main() {
  const force = process.argv.includes("--force");
  const strategyArg = process.argv.find((a) => a.startsWith("--strategy="));
  const chunkStrategy =
    strategyArg?.split("=")[1] === "fixed" ? "fixed" : "semantic";

  console.log(`[QbitX RAG Seed] Indexing curriculum knowledge base (strategy=${chunkStrategy}, force=${force})...`);
  await ensureDbSchema();
  const result = await seedCurriculumRag({ chunkStrategy, force });
  console.log(
    `[QbitX RAG Seed] Complete: ingested=${result.ingestedCount}, skipped=${result.skippedCount}, totalChunks=${result.totalChunks}`
  );
}

main()
  .catch((err) => {
    console.error("[QbitX RAG Seed] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
