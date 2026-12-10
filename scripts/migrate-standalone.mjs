/**
 * Standalone production PostgreSQL migration runner (no devDependencies / drizzle-kit required).
 * Compatible with Neon HTTP and PostgreSQL TCP (with optional sslmode=require).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

async function runMigrations() {
  const databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!databaseUrl || databaseUrl.includes("sample-pooler")) {
    throw new Error(
      "Missing DATABASE_URL or DATABASE_URL_UNPOOLED for standalone migration."
    );
  }

  const migrationsFolder = path.join(process.cwd(), "src/server/db/migrations");
  const journalPath = path.join(migrationsFolder, "meta/_journal.json");
  if (!fs.existsSync(journalPath)) {
    throw new Error(`Drizzle journal not found at ${journalPath}`);
  }

  const journal = JSON.parse(fs.readFileSync(journalPath, "utf-8"));
  const entries = Array.isArray(journal.entries) ? journal.entries : [];

  if (/\.neon\.tech\b/i.test(databaseUrl)) {
    const { neon } = require("@neondatabase/serverless");
    const sql = neon(databaseUrl);

    await sql`CREATE SCHEMA IF NOT EXISTS "drizzle"`;
    await sql`
      CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )
    `;

    const existing = await sql`
      SELECT id, hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY created_at DESC LIMIT 1
    `;
    const lastCreatedAt = existing[0] ? Number(existing[0].created_at) : null;

    let applied = 0;
    for (const entry of entries) {
      if (lastCreatedAt !== null && lastCreatedAt >= entry.when) {
        continue;
      }
      const query = fs.readFileSync(path.join(migrationsFolder, `${entry.tag}.sql`), "utf-8");
      const hash = crypto.createHash("sha256").update(query).digest("hex");
      const statements = query
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean);

      for (const stmt of statements) {
        await sql.query(stmt);
      }
      await sql`
        INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at") VALUES (${hash}, ${entry.when})
      `;
      applied += 1;
      console.log(`[migrate-standalone] Applied ${entry.tag}`);
    }

    console.log(`[migrate-standalone] Complete (${applied} new migrations applied).`);
    return;
  }

  const { Pool } = require("pg");
  const requiresSsl = /sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl);
  const pool = new Pool({
    connectionString: databaseUrl,
    ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  const client = await pool.connect();
  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
        id SERIAL PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )
    `);

    const existingRes = await client.query(
      `SELECT id, hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY created_at DESC LIMIT 1`
    );
    const lastCreatedAt = existingRes.rows[0] ? Number(existingRes.rows[0].created_at) : null;

    let applied = 0;
    for (const entry of entries) {
      if (lastCreatedAt !== null && lastCreatedAt >= entry.when) {
        continue;
      }
      const query = fs.readFileSync(path.join(migrationsFolder, `${entry.tag}.sql`), "utf-8");
      const hash = crypto.createHash("sha256").update(query).digest("hex");
      const statements = query
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean);

      await client.query("BEGIN");
      try {
        for (const stmt of statements) {
          await client.query(stmt);
        }
        await client.query(
          `INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at") VALUES ($1, $2)`,
          [hash, entry.when]
        );
        await client.query("COMMIT");
        applied += 1;
        console.log(`[migrate-standalone] Applied ${entry.tag}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log(`[migrate-standalone] Complete (${applied} new migrations applied).`);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[migrate-standalone] Failed:", err);
    process.exit(1);
  });
