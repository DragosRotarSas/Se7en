import type { PoolClient } from "pg";
import { Problem } from "./api";
import { branches, canManage, eventZone, gallery, type BranchScope } from "./event-options";
import { preparePhotos, storePhotos } from "./event-photos";
import { database, transaction } from "./rospin-db";
import { coordinatorRoles } from "./staff";

export async function coordinatorScope(userId: string, db: Pick<PoolClient, "query"> = database()) {
  const { rows } = await db.query<{ branch: string | null }>(
    'SELECT DISTINCT branch FROM "UserRole" WHERE "userId"=$1 AND role=ANY($2::"Role"[])',
    [userId, coordinatorRoles]);
  if (!rows.length) throw new Problem("coordinatorOnly", 403);
  return rows.map(row => row.branch);
}

function parseFields(form: FormData) {
  function text(key: string, limit: number, required = true) {
    const value = form.get(key) ?? "";
    if (typeof value !== "string" || value.length > limit || value.includes("\0") ||
        (required && !value.trim())) throw new Problem("invalidEvent");
    return value.trim();
  }
  function count(key: string) {
    const n = Number(text(key, 10));
    if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new Problem("invalidEvent");
    return n;
  }
  const branch = text("branch", 32);
  if (branch !== "ALL" && !Object.hasOwn(branches, branch)) throw new Problem("invalidEvent");
  const duration = Number(text("duration", 8));
  if (!(duration > 0 && duration < 1000 && Number.isInteger(duration * 10))) throw new Problem("invalidEvent");
  const start = text("start", 16);
  if (!/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d$/.test(start) || !Number.isFinite(Date.parse(start + "Z")) ||
      new Date(start + "Z").toISOString().slice(0, 16) !== start) throw new Problem("invalidStart");
  return {
    title: text("title", 200), venue: text("venue", 500), description: text("description", 20000),
    organizer: text("organizer", 200, false) || null, duration, capacity: count("capacity"),
    points: count("points"), branch: branch === "ALL" ? null : branch, start,
    agenda: text("agenda", 10000, false).split("\n").map(line => line.trim()).filter(Boolean),
  };
}

// Keep access to an event created or transferred by this coordinator, without
// granting access to other events or attendance records at the destination.
export async function canEditEvent(userId: string, scope: BranchScope, event: { id: number; branch: string | null },
  db: Pick<PoolClient, "query"> = database()) {
  if (canManage(scope, event.branch)) return true;
  const { rowCount } = await db.query(`SELECT 1 FROM "AuditLog"
    WHERE entity='Event' AND "entityId"=$1 AND "actorId"=$2
      AND action IN ('event.created','event.transferred') LIMIT 1`, [event.id, userId]);
  return !!rowCount;
}

async function lockEvent(db: PoolClient, id: number, revision: number, scope: BranchScope, userId: string) {
  const { rows: [event] } = await db.query(
    'SELECT id, branch, revision, thumbnail, images, starts_at FROM "ActiveEvent" WHERE id=$1 FOR UPDATE', [id]);
  if (!event) throw new Problem("notFound", 404);
  if (!await canEditEvent(userId, scope, event, db)) throw new Problem("staffDenied", 403);
  if (revision !== event.revision) throw new Problem("eventChanged", 409);
  return event;
}

async function audit(db: PoolClient, userId: string, id: number, action: string) {
  await db.query(`INSERT INTO "AuditLog" ("actorId",action,entity,"entityId")
    VALUES ($1,$2,'Event',$3)`, [userId, action, id]);
}

export async function saveEvent(userId: string, id: number | null, form: FormData) {
  const data = parseFields(form);
  const photos = await preparePhotos(form.getAll("photos"));
  return transaction(async db => {
    const scope = await coordinatorScope(userId, db);
    if (data.branch === null && !scope.includes(null)) throw new Problem("staffDenied", 403);
    const previous = id ? await lockEvent(db, id, Number(form.get("revision")), scope, userId) : null;
    const existing = previous ? gallery(previous) : [];
    const sources = photos.map(p => p.src);
    if (new Set(sources).size !== sources.length ||
        photos.some(p => !p.upload && !existing.includes(p.src))) throw new Problem("invalidPhoto");
    if (id) {
      const { rows: [seats] } = await db.query(`SELECT count(*)::int AS taken FROM "Registration"
        WHERE "eventId"=$1 AND status='REGISTERED'`, [id]);
      if (data.capacity < seats.taken) throw new Problem("capacityTooSmall", 409);
    }
    // Reject nonexistent local times during the daylight-saving transition.
    const { rows: [time] } = await db.query(`SELECT CASE
        WHEN date_trunc('minute', $3::timestamptz AT TIME ZONE $2) = $1::timestamp THEN $3::timestamptz
        ELSE $1::timestamp AT TIME ZONE $2 END AS instant
      WHERE (($1::timestamp AT TIME ZONE $2) AT TIME ZONE $2) = $1::timestamp`,
      [data.start, eventZone, previous?.starts_at]);
    if (!time) throw new Problem("invalidStart");
    const [thumbnail = "", ...images] = sources;
    const values = [data.title, data.description, data.venue, data.branch, time.instant,
      data.duration, data.capacity, data.points, data.organizer, data.agenda, thumbnail, images];
    const fields = "(title,description,venue,branch,starts_at,duration,capacity,points,organizer,agenda,thumbnail,images)";
    const params = values.map((_, i) => "$" + (i + 1)).join(",");
    const { rows: [saved] } = id
      ? await db.query(`UPDATE "Event" SET ${fields}=(${params}),revision=revision+1 WHERE id=$${values.length + 1} RETURNING id`, [...values, id])
      : await db.query(`INSERT INTO "Event" ${fields} VALUES (${params}) RETURNING id`, values);
    await storePhotos(db, saved.id, photos);
    const action = !previous ? "event.created" : previous.branch === data.branch ? "event.updated" : "event.transferred";
    await audit(db, userId, saved.id, action);
    return { id: saved.id };
  });
}

export function deleteEvent(userId: string, id: number, revision: number) {
  return transaction(async db => {
    await lockEvent(db, id, revision, await coordinatorScope(userId, db), userId);
    await db.query('UPDATE "Event" SET deleted_at=now(), revision=revision+1 WHERE id=$1', [id]);
    await audit(db, userId, id, "event.deleted");
    return { id };
  });
}
