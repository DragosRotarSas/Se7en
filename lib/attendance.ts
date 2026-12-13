import type { PoolClient } from "pg";
import { randomBytes } from "node:crypto";
import { digest } from "./accounts";
import { Problem } from "./api";
import { awardPoints } from "./points";
import { transaction } from "./rospin-db";
import { requireStaffEvent } from "./staff";

const displaySeconds = 30;
const loginSeconds = 10 * 60;

type Source = { eventId: number; staffId: string };
type TokenKind = "display" | "claim";

async function issue(db: PoolClient, source: Source, kind: TokenKind) {
  const token = randomBytes(32).toString("base64url");
  const seconds = kind === "display" ? displaySeconds : loginSeconds;
  await db.query(`
    INSERT INTO "AttendanceToken" (digest, kind, "eventId", "staffId", "expiresAt")
    VALUES ($1, $2, $3, $4, clock_timestamp() + $5 * interval '1 second')`,
    [digest(token), kind, source.eventId, source.staffId, seconds]);
  return { token, seconds };
}

export function generateCode(staffId: string, eventId: number) {
  return transaction(async db => {
    await requireStaffEvent(db, staffId, eventId);
    await db.query('DELETE FROM "AttendanceToken" WHERE "expiresAt" <= now()');
    return issue(db, { eventId, staffId }, "display");
  });
}

async function lookup(db: PoolClient, token: unknown, kind: TokenKind) {
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) throw new Problem("expiredCode", 410);
  const hash = digest(token);
  const { rows: [source] } = await db.query<Source & { claimedBy: string | null }>(`
    SELECT "eventId", "staffId", "claimedBy" FROM "AttendanceToken"
    WHERE digest=$1 AND kind=$2 AND "expiresAt" > clock_timestamp()
    ${kind === "claim" ? "FOR UPDATE" : ""}`, [hash, kind]);
  if (!source) throw new Problem("expiredCode", 410);
  return { ...source, digest: hash };
}

// Validate the short-lived scan before the participant starts entering credentials.
export function beginAttendance(code: unknown) {
  return transaction(async db => {
    const source = await lookup(db, code, "display");
    const event = await requireStaffEvent(db, source.staffId, source.eventId);
    const claim = await issue(db, source, "claim");
    return { claim: claim.token, title: event.title };
  });
}

// Both check-in methods hold the event lock and commit attendance, points and audit together.
export async function recordAttendance(
  db: PoolClient, event: { id: number; points: number }, staffId: string,
  userId: string, registrationId: string | null,
) {
  const { rows: [checkIn] } = await db.query<{ id: string }>(`
    INSERT INTO "CheckIn" ("eventId","userId","registrationId","staffId")
    VALUES ($1,$2,$3,$4) ON CONFLICT ("eventId","userId") DO NOTHING RETURNING id`,
    [event.id, userId, registrationId, staffId]);
  if (!checkIn) return { alreadyCheckedIn: true, points: 0 };

  const award = await awardPoints(userId, event.points, "event.checkin", "events", event.id,
    `event:${event.id}:${userId}`, db);
  const points = award.awarded ? event.points : 0;
  await db.query(`
    INSERT INTO "AuditLog" ("actorId", action, entity, "entityId", details)
    VALUES ($1,'event.checkin','CheckIn',$2,$3)`,
    [staffId, checkIn.id, { eventId: event.id, userId, points, transactionId: award.transactionId }]);
  return { alreadyCheckedIn: false, points };
}

export function finishAttendance(claim: unknown, userId: string) {
  return transaction(async db => {
    const source = await lookup(db, claim, "claim");
    if (source.claimedBy && source.claimedBy !== userId) throw new Problem("expiredCode", 410);
    const event = await requireStaffEvent(db, source.staffId, source.eventId, { lock: true });
    await db.query('UPDATE "AttendanceToken" SET "claimedBy"=$1 WHERE digest=$2', [userId, source.digest]);
    const { rows: [registration] } = await db.query<{id: string}>(`
      SELECT id FROM "Registration" WHERE "eventId"=$1 AND "userId"=$2 AND status <> 'CANCELLED'`,
      [event.id, userId]);
    return recordAttendance(db, event, source.staffId, userId, registration?.id ?? null);
  });
}
