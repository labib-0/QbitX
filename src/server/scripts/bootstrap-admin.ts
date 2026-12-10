import { closeDb, db, schema } from "../db";
import { ensureDbSchema } from "../db/init";
import { auth } from "../auth";
import { eq } from "drizzle-orm";

export async function bootstrapAdmin() {
  console.log("🔐 Starting QbitX Super Admin Bootstrap...");
  await ensureDbSchema();

  const email = (
    process.env.ADMIN_EMAIL ||
    process.env.INITIAL_ADMIN_EMAIL ||
    "admin@qbitx.com"
  ).trim();
  const configuredPassword = process.env.ADMIN_PASSWORD || process.env.INITIAL_ADMIN_PASSWORD;
  const password = configuredPassword || "AdminPassword123!";
  const name = (
    process.env.ADMIN_NAME ||
    process.env.INITIAL_ADMIN_NAME ||
    "System Super Admin"
  ).trim();

  if (
    process.env.NODE_ENV === "production" &&
    (!configuredPassword ||
      configuredPassword === "AdminPassword123!" ||
      configuredPassword === "ChangeMeInProduction123!" ||
      configuredPassword === "password123")
  ) {
    throw new Error(
      "[QbitX Security] In production, INITIAL_ADMIN_PASSWORD must be explicitly provided (or ADMIN_PASSWORD) and cannot use default/sample values."
    );
  }

  const existing = await db.select().from(schema.users).where(eq(schema.users.email, email));

  if (existing.length > 0) {
    await db
      .update(schema.users)
      .set({
        name,
        role: "super_admin",
        status: "active",
        emailVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(schema.users.email, email));

    console.log(`✅ Existing user '${email}' promoted to 'super_admin'.`);
    return;
  }

  try {
    const newUser = await auth.api.signUpEmail({
      body: {
        email,
        password,
        name,
      },
    });

    if (newUser?.user?.id) {
      await db
        .update(schema.users)
        .set({
          role: "super_admin",
          status: "active",
          emailVerified: true,
        })
        .where(eq(schema.users.id, newUser.user.id));

      console.log(`✅ Initial Super Admin '${email}' successfully created and promoted!`);
    }
  } catch (err: unknown) {
    console.error("Error creating super admin:", err instanceof Error ? err.message : err);
    throw err;
  }
}

if (process.argv[1]?.endsWith("bootstrap-admin.ts")) {
  bootstrapAdmin()
    .then(async () => {
      await closeDb();
      process.exit(0);
    })
    .catch(async (e) => {
      await closeDb();
      console.error(e);
      process.exit(1);
    });
}
