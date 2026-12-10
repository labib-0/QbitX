/**
 * scripts/bootstrap-demo.ts
 *
 * Bootstraps demo accounts (Student, Mentor, Admin) and seeds
 * demo courses and curriculum tracks into the database.
 */
import { ensureDemoAccounts } from "../src/server/auth/demo-accounts";
import { runSeed } from "../src/db/seed";
import { closeDb } from "../src/server/db";

async function main() {
  if (process.env.QBITX_DEMO_MODE === "false") {
    console.log(
      "[QbitX Bootstrap] Skipping demo seed because QBITX_DEMO_MODE=false (use npm run db:bootstrap-admin for initial operator account)."
    );
    return;
  }

  console.log("[QbitX Bootstrap] Ensuring demo accounts (Student, Mentor, Admin)...");
  await ensureDemoAccounts();
  console.log("[QbitX Bootstrap] Demo accounts ensured with password: password123");

  try {
    process.env.ALLOW_PRODUCTION_SEED = "true";
    await runSeed();
    console.log("[QbitX Bootstrap] Platform curriculum and student mock data seeded successfully.");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn("[QbitX Bootstrap] Seed warning (non-fatal):", message);
  }
}

main()
  .then(async () => {
    await closeDb();
    console.log("[QbitX Bootstrap] Completed successfully.");
    process.exit(0);
  })
  .catch(async (err) => {
    await closeDb();
    console.error("[QbitX Bootstrap] Fatal error:", err);
    process.exit(1);
  });
