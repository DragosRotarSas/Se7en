import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env.local");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const files = ["core.sql", "events.sql", "accounts.sql", "attendance.sql"];
  if (process.argv.includes("--seed")) files.push("seed.sql");
  for (const file of files) {
    await client.query(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  await client.query("COMMIT");
  console.log("Applied", files.join(", "));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
