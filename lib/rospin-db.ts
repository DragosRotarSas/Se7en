import { Pool, type PoolClient } from "pg";

const shared = globalThis as typeof globalThis & { eventsPool?: Pool };

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  return shared.eventsPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    max: 5,
  });
}


export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await database().connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
