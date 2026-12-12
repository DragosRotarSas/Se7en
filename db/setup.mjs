import { readFile } from "node:fs/promises";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";

const derive = promisify(scrypt);
// Same format lib/accounts.ts checks at login: hex salt, ":", hex scrypt key.
async function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt, 64)).toString("hex");
}

// Default admin and staff accounts for local setup. Skip these on schema upgrades.
// Passwords come from .env.local; local databases fall back to dev passwords.
async function seedStaff(client) {
  const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL);
  const passwords = {
    ADMIN: process.env.SEED_ADMIN_PASSWORD || (local ? "rospin-admin-dev" : ""),
    STAFF_EVENIMENT: process.env.SEED_STAFF_PASSWORD || (local ? "rospin-staff-dev" : ""),
  };
  if (Object.values(passwords).some((p) => p.length < 8)) {
    console.log("Skipped staff accounts: set SEED_ADMIN_PASSWORD and SEED_STAFF_PASSWORD (8+ characters) for a non-local database.");
    return [];
  }
  const branches = { BUCURESTI: "bucuresti", CLUJ_NAPOCA: "cluj", TIMISOARA: "timisoara", PITESTI: "pitesti", BUZAU: "buzau" };
  const accounts = [
    { email: "admin@rospin.local", name: "Admin ROSPIN", role: "ADMIN", branch: null },
    ...Object.entries(branches).map(([branch, slug]) => ({
      email: `staff.${slug}@rospin.local`, name: `Staff ${slug}`, role: "STAFF_EVENIMENT", branch,
    })),
  ];
  for (const account of accounts) {
    const { rows: [user] } = await client.query(
      `INSERT INTO "User" (email,name,branch,"passwordHash") VALUES ($1,$2,$3,$4)
       ON CONFLICT (email) DO UPDATE SET "passwordHash"=EXCLUDED."passwordHash"
       RETURNING id`,
      [account.email, account.name, account.branch, await passwordHash(passwords[account.role])]);
    await client.query(
      `INSERT INTO "UserRole" ("userId",role,branch) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
      [user.id, account.role, account.branch]);
  }
  return accounts.map((a) => `${a.email}  (${a.role}${a.branch ? ", " + a.branch : ""})`);
}

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL in .env.local");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const files = ["core.sql", "events.sql", "accounts.sql", "attendance.sql", "feedback.sql", "management.sql"];
  if (process.argv.includes("--seed")) files.push("seed.sql");
  for (const file of files) {
    await client.query(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  const staff = process.argv.includes("--migrate-only") ? [] : await seedStaff(client);
  await client.query("COMMIT");
  console.log("Applied", files.join(", "));
  if (staff.length) {
    console.log("Staff accounts (password from SEED_ADMIN_PASSWORD / SEED_STAFF_PASSWORD, or the dev default):");
    for (const line of staff) console.log("  " + line);
  }
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
