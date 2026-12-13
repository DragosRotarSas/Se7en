import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Problem } from "./api";
import type { PoolClient } from "pg";
import { coordinatorRoles, staffRoles } from "./staff";
import { database } from "./rospin-db";

const derive = promisify(scrypt);
const lifetime = 7 * 86400;
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function field(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export type Profile = {
  id: string;
  name: string;
  email: string;
  points: number;
  isStaff: boolean;
  isCoordinator: boolean;
};

function sessionHash(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer ([\w-]{43})$/.exec(header)?.[1];
  if (!token) throw new Problem("sessionExpired", 401);
  return digest(token);
}

export async function currentUser(request: Request) {
  const { rows } = await database().query<Profile>(`
    SELECT u.id,u.name,u.email,
      EXISTS (SELECT 1 FROM "UserRole" r WHERE r."userId"=u.id AND r.role=ANY($2::"Role"[])) AS "isStaff",
      EXISTS (SELECT 1 FROM "UserRole" r WHERE r."userId"=u.id AND r.role=ANY($3::"Role"[])) AS "isCoordinator",
      COALESCE((SELECT sum(points) FROM "PointTransaction" WHERE "userId"=u.id),0)::float8 AS points
    FROM "Session" s JOIN "User" u ON u.id=s."userId"
    WHERE s."tokenHash"=$1 AND s."expiresAt">now()`, [sessionHash(request), staffRoles, coordinatorRoles]);
  if (!rows[0]) throw new Problem("sessionExpired", 401);
  return rows[0];
}

export async function currentStaff(request: Request) {
  const user = await currentUser(request);
  if (!user.isStaff) throw new Problem("staffDenied", 403);
  return user;
}

export async function currentCoordinator(request: Request) {
  const user = await currentUser(request);
  if (!user.isCoordinator) throw new Problem("coordinatorOnly", 403);
  return user;
}

export async function startSession(db: PoolClient, userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.query('DELETE FROM "Session" WHERE "expiresAt" <= now()');
  await db.query(`INSERT INTO "Session" ("tokenHash","userId","expiresAt")
    VALUES ($1,$2,now()+$3 * interval '1 second')`, [digest(token), userId, lifetime]);
  return token;
}

export async function endSession(request: Request) {
  await database().query('DELETE FROM "Session" WHERE "tokenHash"=$1', [sessionHash(request)]);
}

async function passwordKey(password: string, salt: string) {
  return await derive(password, salt, 64) as Buffer;
}

function normalizeEmail(value: unknown) {
  const email = field(value).toLowerCase();
  if (email.length > 254 || email.includes("\0") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Problem("invalidEmail");
  return email;
}

export async function accountStep(value: unknown) {
  const { rowCount } = await database().query(
    'SELECT 1 FROM "User" WHERE email=$1', [normalizeEmail(value)]);
  return rowCount ? "login" : "signup";
}

export async function identify(db: PoolClient, data: Record<string, unknown>, mode: unknown) {
  if (mode !== "login" && mode !== "signup") throw new Problem("invalidRequest");
  const email = normalizeEmail(data.email);
  const name = field(data.name);
  const password = typeof data.password === "string" ? data.password : "";
  if (mode === "signup" && (!name || name.length > 120 || name.includes("\0")))
    throw new Problem("invalidContact");

  const { rows: [user] } = await db.query(
    'SELECT id,"passwordHash" FROM "User" WHERE email=$1', [email]);
  if (user || mode === "login") {
    if (mode === "signup") throw new Problem("emailTaken", 409);
    const [salt, key] = user?.passwordHash?.split(":") ?? ["missing", ""];
    const actual = await passwordKey(password, salt);
    if (!key || !timingSafeEqual(actual, Buffer.from(key, "hex")))
      throw new Problem("invalidCredentials", 401);
    return { id: user.id as string };
  }

  if (password.length < 8) throw new Problem("passwordLength");
  const salt = randomBytes(16).toString("hex");
  const key = await passwordKey(password, salt);
  const { rows: [created] } = await db.query<{ id: string }>(
    `INSERT INTO "User" (email,name,"passwordHash") VALUES ($1,$2,$3)
     ON CONFLICT (email) DO NOTHING RETURNING id`, [email,name,salt + ":" + key.toString("hex")]);
  if (!created) throw new Problem("emailTaken", 409);
  await db.query(`INSERT INTO "UserRole" ("userId",role) VALUES ($1,'PARTICIPANT')`, [created.id]);
  return created;
}
