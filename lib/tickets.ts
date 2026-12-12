import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { database } from "./rospin-db";
import { validId } from "./events";
import type { PoolClient } from "pg";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
class Problem extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function key(name: string) {
  const value = process.env[name];
  if (!value || !/^[a-f0-9]{64}$/.test(value)) throw new Problem("Configure the local event keys.", 503);
  return Buffer.from(value, "hex");
}

type Event = { id: number; capacity: number; branch: string | null; starts_at: Date; open: boolean };
type Signup = { id: string; userId: string; status: "REGISTERED" | "WAITLISTED" | "CANCELLED" };
type Data = Record<string, unknown>;
function field(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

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
    throw Error("Invalid format");
  }
  const input = parts[0] + "." + parts[1];
  const expected = Buffer.from(signature(input, signingKey));
  const supplied = Buffer.from(parts[2]);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw Error("Invalid signature");
  }
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  if (payload.eventId !== eventId || !Number.isSafeInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now()/1000) || typeof payload.registrationId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(payload.registrationId)) {
    throw Error("Invalid ticket claims");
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

const cookieName = (id: number) => "rospin_ticket_" + id;

export async function savedTicket(event: { id: number; startsAt: string }) {
  const token = (await cookies()).get(cookieName(event.id))?.value;
  if (!token) return null;
  const { rows } = await database().query<Signup>(
    `SELECT id,status,"userId" FROM "Registration"
     WHERE "eventId"=$1 AND "managementHash"=$2 AND status <> 'CANCELLED'`,
    [event.id,hash(token)]
  );
  return rows.length ? ticket({id:event.id,starts_at:new Date(event.startsAt)}, rows[0]) : null;
}

async function signup(db: PoolClient, event: Event, data: Data, token: string) {
  const name = field(data.name);
  const email = field(data.email).toLowerCase();
  if (!event.open) throw new Problem("Registration has closed.", 409);
  if (!name || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || (email + name).includes("\0")) throw new Problem("Enter a name and a valid email address.");
  // Email is a contact identifier only. Never authenticate or grant roles from this form.
  await db.query('INSERT INTO "User" (email,name) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING', [email,name]);

  const result = await db.query<Signup>(`
    INSERT INTO "Registration" ("eventId","userId",full_name,email,"managementHash",status)
    SELECT $1,id,$2,$3,$4,
      (CASE WHEN (SELECT count(*) FROM "Registration" WHERE "eventId"=$1 AND status='REGISTERED') < $5::int
        THEN 'REGISTERED' ELSE 'WAITLISTED' END)::"RegistrationStatus"
    FROM "User" WHERE email=$3
    ON CONFLICT DO NOTHING RETURNING id,"userId",status`, [event.id,name,email,hash(token),event.capacity]);
  const row = result.rows[0];
  if (!row) throw new Problem("This email already has a place or a waitlist entry.", 409);
  await audit(db, "event." + row.status.toLowerCase(), row.id);
  return ticket(event,row);
}

async function manage(db: PoolClient, event: Event, token: string, cancel: boolean) {
  const { rows } = await db.query<Signup>(`SELECT id,status,"userId" FROM "Registration"
    WHERE "eventId"=$1 AND "managementHash"=$2 FOR UPDATE`, [event.id,hash(token)]);
  const row = rows[0];
  if (!row) throw new Problem("Reservation not found.", 404);
  if (!cancel) return ticket(event,row);
  if (!event.open || row.status === "CANCELLED") throw new Problem("Cancellation is closed.", 409);
  if ((await db.query('SELECT 1 FROM "CheckIn" WHERE "registrationId"=$1',[row.id])).rowCount)
    throw new Problem("Already checked in.", 409);
  await db.query(`UPDATE "Registration" SET status='CANCELLED' WHERE id=$1`, [row.id]);
  await audit(db,"event.cancelled",row.id);
  return { status: "CANCELLED", qr: null };
}

async function checkIn(db: PoolClient, event: Event, data: Data) {
  const staff = await db.query(`SELECT u.id FROM "User" u JOIN "UserRole" r ON r."userId"=u.id
    WHERE u.email=$1 AND r.role IN ('STAFF_EVENIMENT','ADMIN') AND (r.branch IS NULL OR r.branch=$2)`,
    [process.env.EVENT_STAFF_EMAIL || "scanner.bucuresti@example.com",event.branch]);
  if (!staff.rowCount) throw new Problem("Staff access denied for this branch.",403);
  const signingKey = key("EVENT_SIGNING_KEY");
  const token = field(data.token);
  if (token.length > 1024) throw new Problem("Invalid ticket.");
  let id: string;
  try {
    id = verifyTicket(token, event.id, signingKey);
  } catch {
    throw new Problem("Invalid, expired or wrong-event ticket.", 400);
  }
  const result = await db.query(`INSERT INTO "CheckIn" ("eventId","userId","registrationId","staffId")
    SELECT "eventId","userId",id,$1 FROM "Registration"
    WHERE id=$2 AND "eventId"=$3 AND status='REGISTERED'
    ON CONFLICT ("eventId","userId") DO NOTHING RETURNING id`,[staff.rows[0].id,id,event.id]);
  if (!result.rowCount) throw new Problem("Already checked in or registration inactive.",409);
  await audit(db,"event.checkin",id,staff.rows[0].id);
  return { status: "CHECKED_IN" };
}

type Action = "create" | "status" | "cancel" | "checkin";
export async function handle(request: Request, id: string, action: Action) {
  const headers = { "Cache-Control":"no-store" };
  try {
    if (!validId(id)) throw new Problem("Event not found.",404);
    if (action === "checkin") {
      const provided = request.headers.get("authorization") || "";
      if (!/^Bearer [a-f0-9]{64}$/.test(provided) ||
        !timingSafeEqual(Buffer.from(provided.slice(7),"hex"),key("EVENT_STAFF_KEY")))
        throw new Problem("Invalid staff key.",403);
    }
    const jar = await cookies();
    const name = cookieName(Number(id));
    const token = jar.get(name)?.value;
    if ((action === "status" || action === "cancel") && !token)
      throw new Problem("Reservation not found.",404);
    const data = await request.json().catch(()=>null);
    if (!data || typeof data !== "object") throw new Problem("Invalid request.");
    const db = await database().connect();
    try {
      await db.query("BEGIN");
      const {rows} = await db.query<Event>(`SELECT *, starts_at > clock_timestamp() AS open
        FROM "Event" WHERE id=$1 FOR UPDATE`,[id]);
      if (!rows.length) throw new Problem("Event not found.",404);
      const event = rows[0];
      if (action === "create" && token) {
        const existing = await db.query(`SELECT 1 FROM "Registration"
          WHERE "eventId"=$1 AND "managementHash"=$2 AND status <> 'CANCELLED'`,[event.id,hash(token)]);
        if (existing.rowCount) throw new Problem("This email already has a place or a waitlist entry.",409);
      }
      const newToken = action === "create" ? randomBytes(32).toString("hex") : null;
      const result = action === "checkin" ? await checkIn(db,event,data)
        : action === "create" ? await signup(db,event,data,newToken!)
        : await manage(db,event,token!,action === "cancel");
      await db.query("COMMIT");
      if (newToken || action === "cancel") {
        jar.set(name, newToken ?? "", {
          httpOnly: true, sameSite: "lax", path: "/",
          secure: new URL(request.url).protocol === "https:",
          maxAge: newToken ? Math.ceil((event.starts_at.getTime()-Date.now())/1000) + 43200 : 0,
        });
      }
      return Response.json(result,{status:action === "create" ? 201 : 200,headers});
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally { db.release(); }
  } catch (error) {
    const problem = error instanceof Problem ? error : new Problem("Event service unavailable.",503);
    return Response.json({ error: problem.message },{status:problem.status,headers});
  }
}
