import { getDatabase } from "@netlify/database";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  __swyDrizzleDb?: NodePgDatabase;
};

function createDb(): NodePgDatabase {
  const databaseUrl = process.env.DATABASE_URL;
  const pool = databaseUrl
    ? new Pool({ connectionString: databaseUrl })
    : (getDatabase().pool as unknown as Pool);
  return drizzle(pool);
}

function getDb(): NodePgDatabase {
  globalForDb.__swyDrizzleDb ??= createDb();
  return globalForDb.__swyDrizzleDb;
}

export const db = new Proxy({} as NodePgDatabase, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
}) as NodePgDatabase;
