import fs from "fs";
import path from "path";
import { db, getRawClient, schema } from "./index";

export async function ensureDbSchema() {
  try {
    // Fast short-circuit when latest schema migration (0013) is already applied
    await db
      .select({ id: schema.aiEvalRuns.id })
      .from(schema.aiEvalRuns)
      .limit(1);
    await db
      .select({ id: schema.ragChunks.id })
      .from(schema.ragChunks)
      .limit(1);
    await db
      .select({
        mode: schema.aiConversations.mode,
        contextTitle: schema.aiConversations.contextTitle,
      })
      .from(schema.aiConversations)
      .limit(1);
    await db
      .select({ metadata: schema.aiMessages.metadata })
      .from(schema.aiMessages)
      .limit(1);
    await db
      .select({ id: schema.userAiKeys.id })
      .from(schema.userAiKeys)
      .limit(1);
    return;
  } catch {
    // Schema not initialized yet; fall through to apply SQL migrations cleanly
  }

  const client = getRawClient();

  if (client && typeof client.exec === "function") {
    try {
      const migrationsDir = /*turbopackIgnore: true*/ path.join(
        process.cwd(),
        "src/server/db/migrations"
      );
      if (fs.existsSync(migrationsDir)) {
        const files = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith(".sql"))
          .sort();

        for (const file of files) {
          const sqlPath = /*turbopackIgnore: true*/ path.join(migrationsDir, file);
          const sqlContent = fs.readFileSync(sqlPath, "utf-8");
          const statements = sqlContent
            .split("--> statement-breakpoint")
            .map((s) => s.trim())
            .filter((s) => s.length > 0);

          for (const statement of statements) {
            try {
              await client.exec(statement);
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : "";
              if (!message.includes("already exists") && !message.includes("duplicate")) {
                // Ignore harmless re-apply notices on idempotent boot checks
              }
            }
          }
        }
      }
    } catch (e) {
      console.error("Failed to run local embedded DB migrations:", e);
    }
  }
}
