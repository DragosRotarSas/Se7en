import type { PoolClient } from "pg";
import { Problem } from "./api";
import { database } from "./rospin-db";

export const coordinatorRoles = ["COORDONATOR_FILIALA", "ADMIN"];
export const staffRoles = ["STAFF_EVENIMENT", ...coordinatorRoles];

export type StaffEvent = { id: number; title: string; startsAt: string; venue: string };

const staffAccess = `EXISTS (
  SELECT 1 FROM "UserRole" r
  WHERE r."userId"=$1 AND r.role=ANY($2::"Role"[])
    AND (r.branch IS NULL OR r.branch=e.branch)
)`;

export async function staffEvents(userId: string, roles = staffRoles) {
  const { rows } = await database().query<StaffEvent>(`
    SELECT e.id, e.title, e.starts_at AS "startsAt", e.venue FROM "ActiveEvent" e
    WHERE ${staffAccess}
    ORDER BY abs(extract(epoch FROM e.starts_at - now())), e.id`, [userId, roles]);
  return rows;
}

export async function requireStaffEvent(
  db: PoolClient, userId: string, eventId: number, { lock = false, roles = staffRoles } = {},
) {
  const { rows: [event] } = await db.query<{ id: number; title: string; points: number; starts_at: Date; duration: number }>(`
    SELECT e.id, e.title, e.points, e.starts_at, e.duration::float8 AS duration FROM "ActiveEvent" e
    WHERE e.id=$3 AND ${staffAccess} ${lock ? "FOR UPDATE" : ""}`, [userId, roles, eventId]);
  if (!event) throw new Problem("staffDenied", 403);
  return event;
}
