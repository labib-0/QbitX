import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export interface RawDbClient {
  exec: (sql: string) => Promise<unknown>;
  close?: () => Promise<void>;
}

type QbitxDbInstance = PgliteDatabase<typeof schema>;

interface PgPoolLike {
  query: (sql: string) => Promise<unknown>;
  end: () => Promise<void>;
}

interface GlobalDbStore {
  __qbitx_raw_client?: RawDbClient;
  __qbitx_db_instance?: QbitxDbInstance;
  __qbitx_pglite_client?: RawDbClient;
  __qbitx_pg_pool?: PgPoolLike;
}

function createRemoteOrTcpDb(databaseUrl: string, store: GlobalDbStore): QbitxDbInstance {
  if (/\.neon\.tech\b/i.test(databaseUrl)) {
    const { neon } = require("@neondatabase/serverless");
    const { drizzle } = require("drizzle-orm/neon-http");
    const sql = neon(databaseUrl);
    store.__qbitx_raw_client = sql as unknown as RawDbClient;
    const neonInstance = drizzle(sql, { schema }) as unknown as QbitxDbInstance;
    store.__qbitx_db_instance = neonInstance;
    return neonInstance;
  }

  const { Pool } = require("pg");
  const { drizzle } = require("drizzle-orm/node-postgres");
  const requiresSsl = /sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl);
  const pool = new Pool({
    connectionString: databaseUrl,
    ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  }) as PgPoolLike;

  store.__qbitx_pg_pool = pool;
  store.__qbitx_raw_client = {
    exec: (statement: string) => pool.query(statement),
    close: () => pool.end(),
  };
  const pgInstance = drizzle(pool, { schema }) as unknown as QbitxDbInstance;
  store.__qbitx_db_instance = pgInstance;
  return pgInstance;
}

export function getRawClient(): RawDbClient {
  getDb();
  const client = (globalThis as unknown as GlobalDbStore).__qbitx_raw_client;
  if (!client) {
    throw new Error("Database raw client failed to initialize.");
  }
  return client;
}

export function getDb(): QbitxDbInstance {
  const g = globalThis as unknown as GlobalDbStore;
  if (g.__qbitx_db_instance) return g.__qbitx_db_instance;

  const databaseUrl = process.env.DATABASE_URL;
  const isProduction = process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE_TEST !== "true";

  // Production Enforcement: Strict PostgreSQL requirement
  if (isProduction) {
    if (!databaseUrl || databaseUrl.includes("sample-pooler")) {
      throw new Error(
        "FATAL: Missing or invalid DATABASE_URL for production environment. Neon or PostgreSQL connection string is strictly required. Embedded PGlite fallback is prohibited in production."
      );
    }
    return createRemoteOrTcpDb(databaseUrl, g);
  }

  // Development / Test Environments: Use Neon HTTP or local TCP PostgreSQL if configured
  if (databaseUrl && !databaseUrl.includes("sample-pooler")) {
    return createRemoteOrTcpDb(databaseUrl, g);
  }

  // Explicit Local Development & Test: Embedded PostgreSQL via PGlite
  const { PGlite } = require("@electric-sql/pglite");
  const { drizzle } = require("drizzle-orm/pglite");

  if (!g.__qbitx_pglite_client) {
    g.__qbitx_pglite_client = new PGlite(process.env.NODE_ENV === "test" ? undefined : "./.local-db");
  }
  g.__qbitx_raw_client = g.__qbitx_pglite_client;
  const pgliteInstance = drizzle(g.__qbitx_pglite_client, { schema }) as unknown as QbitxDbInstance;
  g.__qbitx_db_instance = pgliteInstance;
  return pgliteInstance;
}

export async function closeDb(): Promise<void> {
  const g = globalThis as unknown as GlobalDbStore;
  try {
    if (g.__qbitx_pg_pool) {
      await g.__qbitx_pg_pool.end();
    } else if (g.__qbitx_pglite_client && typeof g.__qbitx_pglite_client.close === "function") {
      await g.__qbitx_pglite_client.close();
    }
  } finally {
    delete g.__qbitx_pg_pool;
    delete g.__qbitx_pglite_client;
    delete g.__qbitx_raw_client;
    delete g.__qbitx_db_instance;
  }
}

export const db = new Proxy({} as QbitxDbInstance, {
  get(_target, prop) {
    const activeDb = getDb();
    const val = Reflect.get(activeDb as object, prop);
    return typeof val === "function" ? val.bind(activeDb) : val;
  },
});

export { schema };
