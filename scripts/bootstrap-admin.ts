/**
 * scripts/bootstrap-admin.ts
 *
 * Production-safe operator script to create or promote an initial Super Admin account
 * from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME (or INITIAL_ADMIN_* fallback)
 * without seeding demo student or showcase accounts.
 */
import { bootstrapAdmin } from "../src/server/scripts/bootstrap-admin";
import { closeDb } from "../src/server/db";

bootstrapAdmin()
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (err) => {
    await closeDb();
    console.error("[QbitX Admin Bootstrap] Fatal error:", err);
    process.exit(1);
  });
