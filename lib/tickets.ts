import { currentUser, field, identify, startSession } from "./accounts";
import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { errorResponse, json, Problem, readBody } from "./api";
import { database, transaction } from "./rospin-db";
import { validId } from "./events";
import type { PoolClient } from "pg";

function key(name: string) {
  const value = process.env[name];
  if (!value || !/^[a-f0-9]{64}$/.test(value)) throw new Problem("missingKeys", 503);
  return Buffer.from(value, "hex");
}

type Event = { id: number; capacity: number; branch: string | null; starts_at: Date; open: boolean };
type Signup = { id: string; userId: string; status: "REGISTERED" | "WAITLISTED" | "CANCELLED" };
type Data = Record<string, unknown>;
async function audit(db: PoolClient, action: string, id: string, actor: string | null = null) {
  await db.query(`INSERT INTO "AuditLog" ("actorId",action,entity,"entityId")
    VALUES ($1,$2,'Registration',$3)`, [actor, action, id]);
}

// One fixed JWS profile. No algorithm or key selection from untrusted input.
const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url");

function signature(input: string, signingKey: Buffer) {
  return createHmac("sha256", signingKey).update(input).digest("base64url");
}

function verifyTicket(token: string, eventId: number, signingKey: Buffer): string {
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

async function ticket(event: Pick<Event,"id"|"starts_at">, row: Signup) {
  const exp = Math.floor(event.starts_at.getTime()/1000) + 12 * 3600;
  if (row.status !== "REGISTERED" || exp <= Date.now()/1000) return { status: row.status, qr: null };
  const payload = JSON.stringify({ eventId: event.id, registrationId: row.id, exp });
  const input = header + "." + Buffer.from(payload).toString("base64url");
  const token = input + "." + signature(input, key("EVENT_SIGNING_KEY"));
  return { status: row.status, qr: await QRCode.toDataURL(token, { width: 560, margin: 4 }) };
}

async function signup(db: PoolClient, event: Event, userId: string) {
  if (!event.open) throw new Problem("registrationClosedError", 409);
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
  return { status: "CANCELLED", qr: null };
}

async function checkIn(db: PoolClient, event: Event, data: Data) {
  const staff = await db.query(`SELECT u.id FROM "User" u JOIN "UserRole" r ON r."userId"=u.id
    WHERE u.email=$1 AND r.role IN ('STAFF_EVENIMENT','ADMIN') AND (r.branch IS NULL OR r.branch=$2)`,
    [process.env.EVENT_STAFF_EMAIL || "scanner.bucuresti@example.com",event.branch]);
  if (!staff.rowCount) throw new Problem("staffDenied",403);
  const signingKey = key("EVENT_SIGNING_KEY");
  const token = field(data.token);
  if (token.length > 1024) throw new Problem("invalidTicket");
  let id: string;
  try {
    id = verifyTicket(token, event.id, signingKey);
  } catch {
    throw new Problem("invalidTicket", 400);
  }
  const result = await db.query(`INSERT INTO "CheckIn" ("eventId","userId","registrationId","staffId")
    SELECT "eventId","userId",id,$1 FROM "Registration"
    WHERE id=$2 AND "eventId"=$3 AND status='REGISTERED'
    ON CONFLICT ("eventId","userId") DO NOTHING RETURNING id`,[staff.rows[0].id,id,event.id]);
  if (!result.rowCount) throw new Problem("inactiveOrCheckedIn",409);
  await audit(db,"event.checkin",id,staff.rows[0].id);
  return { status: "CHECKED_IN" };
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
      const { rows: [row] } = await database().query<Signup & { starts_at: Date }>(
        `SELECT r.id,r.status,r."userId",e.starts_at FROM "Registration" r
         JOIN "Event" e ON e.id=r."eventId"
         WHERE r."eventId"=$1 AND r."userId"=$2 AND r.status <> 'CANCELLED'`,
        [id,user.id]
      );
      if (!row && request.method === "PATCH") throw new Problem("reservationNotFound", 404);
      return json(row ? await ticket({ id: Number(id), starts_at: row.starts_at }, row) : null);
    }
    const data = await readBody(request);
    const guest = action === "create" && !request.headers.has("authorization");
    const user = action === "checkin" || guest ? null : await currentUser(request);

    const result = await transaction(async db => {
      // Verify credentials before taking the event's capacity lock.
      const account = action === "create" && !user ? await identify(db,data,data.mode) : null;
      const {rows: [event]} = await db.query<Event>(`SELECT *, starts_at > clock_timestamp() AS open
        FROM "Event" WHERE id=$1 FOR UPDATE`,[id]);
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
