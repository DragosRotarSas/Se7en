import { recordAttendance } from "./attendance";
import { requireStaffEvent, staffRoles } from "./staff";
import { currentUser, field, identify, startSession } from "./accounts";
import { createHmac, timingSafeEqual } from "node:crypto";
import { errorResponse, json, Problem, readBody } from "./api";
import { database, transaction } from "./rospin-db";
import { validId } from "./events";
import type { PoolClient } from "pg";

function key(name: string) {
  const value = process.env[name];
  if (!value || !/^[a-f0-9]{64}$/.test(value)) throw new Problem("missingKeys", 503);
  return Buffer.from(value, "hex");
}

type Event = { id: number; points: number; capacity: number; branch: string | null; starts_at: Date; open: boolean; duration: number | string };
type Signup = { id: string; userId: string; status: "REGISTERED" | "WAITLISTED" | "CANCELLED" };
type Data = Record<string, unknown>;
async function audit(db: PoolClient, action: string, id: string, actor: string | null = null) {
  await db.query(`INSERT INTO "AuditLog" ("actorId",action,entity,"entityId")
    VALUES ($1,$2,'Registration',$3)`, [actor, action, id]);
}

// Keep accepting previously downloaded tickets on the original staff-key endpoint.
const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");

function signature(input: string, signingKey: Buffer) {
  return createHmac("sha256", signingKey).update(input).digest("base64url");
}

function verifyLegacyTicket(token: string, eventId: number, signingKey: Buffer): string {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== header || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    throw new Problem("invalidTicket");
  }
  const input = parts[0] + "." + parts[1];
  const expected = Buffer.from(signature(input, signingKey));
  const supplied = Buffer.from(parts[2]);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new Problem("invalidTicket");
  }
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  if (payload.eventId !== eventId || !Number.isSafeInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now()/1000) || typeof payload.registrationId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(payload.registrationId)) {
    throw new Problem("invalidTicket");
  }
  return payload.registrationId;
}

// Orbit carries the registration UUID and a 128-bit authentication tag.
// The event and expiry are bound to the code without adding extra rings.
type TicketEvent = Pick<Event, "id" | "starts_at" | "duration">;
// Tickets stay valid until 2 days after the event ends (start + duration).
// app/events.ts marks the event as past at the same moment.
function expires(event: TicketEvent) {
  return Math.floor(event.starts_at.getTime()/1000)
    + Math.round(Number(event.duration) * 3600) + 2 * 86400;
}

function orbitTag(event: TicketEvent, id: Buffer, signingKey: Buffer) {
  return createHmac("sha256", signingKey)
    .update(`orbit-v1:${event.id}:${expires(event)}:`)
    .update(id).digest().subarray(0, 16);
}

function registrationId(id: Buffer) {
  return id.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

function verifyOrbit(token: string, event: TicketEvent, signingKey: Buffer): string {
  const bytes = Buffer.from(token, "base64url");
  if (bytes.length !== 32 || bytes.toString("base64url") !== token ||
      expires(event) <= Date.now()/1000) throw new Problem("invalidTicket");
  const id = bytes.subarray(0, 16);
  if (!timingSafeEqual(bytes.subarray(16), orbitTag(event, id, signingKey)))
    throw new Problem("invalidTicket");
  return registrationId(id);
}

function ticket(event: TicketEvent, row: Signup) {
  if (row.status !== "REGISTERED" || expires(event) <= Date.now()/1000)
    return { status: row.status, orbit: null };
  const id = Buffer.from(row.id.replaceAll("-", ""), "hex");
  const tag = orbitTag(event, id, key("EVENT_SIGNING_KEY"));
  return { status: row.status, orbit: Buffer.concat([id, tag]).toString("base64url") };
}

async function signup(db: PoolClient, event: Event, userId: string) {
  if (!event.open) throw new Problem("registrationClosedError", 409);
  if ((await db.query('SELECT 1 FROM "CheckIn" WHERE "eventId"=$1 AND "userId"=$2', [event.id, userId])).rowCount)
    throw new Problem("checkedIn", 409);
  const result = await db.query<Signup>(`
    INSERT INTO "Registration" ("eventId","userId",full_name,email,status)
    SELECT $1,id,name,email,
      (CASE WHEN (SELECT count(*) FROM "Registration" WHERE "eventId"=$1 AND status='REGISTERED') < $3::int
        THEN 'REGISTERED' ELSE 'WAITLISTED' END)::"RegistrationStatus"
    FROM "User" WHERE id=$2
    ON CONFLICT DO NOTHING RETURNING id,"userId",status`, [event.id,userId,event.capacity]);
  const row = result.rows[0];
  if (!row) throw new Problem("duplicate", 409);
  await audit(db, "event." + row.status.toLowerCase(), row.id, userId);
  return ticket(event,row);
}

async function cancel(db: PoolClient, event: Event, userId: string) {
  const { rows } = await db.query<Signup>(`SELECT id,status,"userId" FROM "Registration"
    WHERE "eventId"=$1 AND "userId"=$2 AND status <> 'CANCELLED' FOR UPDATE`, [event.id,userId]);
  const row = rows[0];
  if (!row) throw new Problem("reservationNotFound", 404);
  if (!event.open || row.status === "CANCELLED") throw new Problem("cannotCancel", 409);
  if ((await db.query('SELECT 1 FROM "CheckIn" WHERE "registrationId"=$1',[row.id])).rowCount)
    throw new Problem("checkedIn", 409);
  await db.query(`UPDATE "Registration" SET status='CANCELLED' WHERE id=$1`, [row.id]);
  await audit(db,"event.cancelled",row.id,userId);
  return { status: "CANCELLED", orbit: null };
}

async function checkIn(db: PoolClient, event: Event, data: Data) {
  const staff = await db.query(`SELECT u.id FROM "User" u JOIN "UserRole" r ON r."userId"=u.id
    WHERE u.email=$1 AND r.role=ANY($3::"Role"[]) AND (r.branch IS NULL OR r.branch=$2)`,
    [process.env.EVENT_STAFF_EMAIL || "scanner.bucuresti@example.com",event.branch,staffRoles]);
  if (!staff.rowCount) throw new Problem("staffDenied",403);
  return validateRegistration(db, event, staff.rows[0].id, field(data.token));
}

async function validateRegistration(
  db: PoolClient, event: TicketEvent & { points: number }, staffId: string, token: string,
) {
  const signingKey = key("EVENT_SIGNING_KEY");
  if (token.length > 1024) throw new Problem("invalidTicket");
  let id: string;
  try {
    id = token.includes(".")
      ? verifyLegacyTicket(token, event.id, signingKey)
      : verifyOrbit(token, event, signingKey);
  } catch {
    throw new Problem("invalidTicket", 400);
  }
  const { rows: [registration] } = await db.query<Signup>(`
    SELECT id,"userId",status FROM "Registration"
    WHERE id=$1 AND "eventId"=$2 AND status='REGISTERED'`, [id, event.id]);
  if (!registration) throw new Problem("inactiveOrCheckedIn",409);
  const result = await recordAttendance(db, event, staffId, registration.userId, id);
  if (result.alreadyCheckedIn) throw new Problem("checkedIn", 409);
  return { status: "CHECKED_IN" };
}

// From the event page the scanner is pinned to that event. From the main
// menu, the registration determines the event. In both cases enforce scope.
export async function scanOrbit(staffId: string, data: Data) {
  const token = field(data.token);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Problem("invalidTicket");
  const id = registrationId(Buffer.from(token, "base64url").subarray(0, 16));
  return transaction(async db => {
    const { rows: [registration] } = await db.query<{ eventId: number }>(
      'SELECT "eventId" FROM "Registration" WHERE id=$1', [id]);
    if (!registration || (data.eventId != null && String(data.eventId) !== String(registration.eventId))) {
      throw new Problem("invalidTicket");
    }
    const event = await requireStaffEvent(db, staffId, registration.eventId, { lock: true });
    return validateRegistration(db, event, staffId, token);
  });
}

type Action = "create" | "status" | "cancel" | "checkin";
export async function handle(request: Request, id: string, action: Action) {
  try {
    if (!validId(id)) throw new Problem("notFound",404);
    if (action === "checkin") {
      const provided = request.headers.get("authorization") || "";
      if (!/^Bearer [a-f0-9]{64}$/.test(provided) ||
        !timingSafeEqual(Buffer.from(provided.slice(7),"hex"),key("EVENT_STAFF_KEY")))
        throw new Problem("invalidStaffKey",403);
    }
    if (action === "status") {
      const user = await currentUser(request);
      const { rows: [row] } = await database().query<Signup & { starts_at: Date; duration: number; scanned: boolean }>(
        `SELECT r.id,r.status,e.starts_at,e.duration::float8 AS duration,c.id IS NOT NULL AS scanned
         FROM "ActiveEvent" e
         LEFT JOIN "Registration" r ON r."eventId"=e.id AND r."userId"=$2 AND r.status <> 'CANCELLED'
         LEFT JOIN "CheckIn" c ON c."eventId"=e.id AND c."userId"=$2
         WHERE e.id=$1 AND (r.id IS NOT NULL OR c.id IS NOT NULL)`,
        [id,user.id]
      );
      if (row?.scanned) return json({ status: "CHECKED_IN", orbit: null, scanned: true });
      if (!row && request.method === "PATCH") throw new Problem("reservationNotFound", 404);
      return json(row ? ticket({ id: Number(id), starts_at: row.starts_at, duration: row.duration }, row) : null);
    }
    const data = await readBody(request);
    const guest = action === "create" && !request.headers.has("authorization");
    const user = action === "checkin" || guest ? null : await currentUser(request);

    const result = await transaction(async db => {
      // Verify credentials before taking the event's capacity lock.
      const account = action === "create" && !user ? await identify(db,data,data.mode) : null;
      const {rows: [event]} = await db.query<Event>(`SELECT *, starts_at > clock_timestamp() AS open
        FROM "ActiveEvent" WHERE id=$1 FOR UPDATE`,[id]);
      if (!event) throw new Problem("notFound",404);
      if (action === "checkin") return checkIn(db,event,data);
      const userId = user?.id ?? account?.id;
      if (!userId) throw new Problem("reservationNotFound",404);
      if (action === "cancel") return cancel(db,event,userId);
      const pass = await signup(db,event,userId);
      return {
        ...pass,
        sessionToken: account ? await startSession(db,userId) : undefined,
      };
    });
    return json(result, action === "create" ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
