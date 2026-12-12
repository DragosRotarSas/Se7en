import { Pool } from "pg";

const shared = globalThis as typeof globalThis & { eventsPool?: Pool };

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
  return shared.eventsPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    max: 5,
  });
}

