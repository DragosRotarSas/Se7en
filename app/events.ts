import { database } from "../lib/rospin-db";
import { validId } from "../lib/events";

export type CardEvent = {
  id: number;
  title: string;
  venue: string;
  branch: string | null;
  thumbnail: string;
  startsAt: string;
  capacity: number;
  taken: number;
  open: boolean;
  /** Two days after the event ends (start + duration): tickets no longer
   *  scan and only the event's information is shown. Keep in step with the
   *  ticket expiry in lib/tickets.ts. */
  past: boolean;
  attended?: boolean;
  points: number | null;
};

export type EventInfo = CardEvent & {
  description: string;
  /** Length in hours, e.g. 1.5. */
  duration: number;
  /** Extra photos shown after the thumbnail on the event page. */
  images: string[];
  waiting: number;
  agenda: string[];
  organizer: string | null;
};

const columns = `e.id,e.title,e.branch,e.venue,e.thumbnail,e.capacity,e.starts_at AS "startsAt",
        e.starts_at > now() AS open, e.starts_at + e.duration * interval '1 hour' + interval '2 days' <= now() AS past, e.points,
        (SELECT count(*)::int FROM "Registration" r
          WHERE r."eventId"=e.id AND r.status='REGISTERED') AS taken`;

type DatabaseRow<T> = Omit<T, "startsAt"> & { startsAt: Date };

export async function listEvents(userId?: string): Promise<CardEvent[]> {
  const { rows } = await database().query<DatabaseRow<CardEvent>>(`
 SELECT ${columns}, c.id IS NOT NULL AS attended FROM "Event" e
 LEFT JOIN "CheckIn" c ON c."eventId"=e.id AND c."userId"=$1::uuid
 WHERE $1 IS NULL OR c.id IS NOT NULL OR EXISTS (
   SELECT 1 FROM "Registration" mine
   WHERE mine."eventId"=e.id AND mine."userId"=$1 AND mine.status <> 'CANCELLED'
 )
 ORDER BY (e.starts_at > now()) DESC,
          CASE WHEN e.starts_at > now() THEN e.starts_at END ASC,
          e.starts_at DESC, e.id`, [userId ?? null]);
  return rows.map((row) => ({ ...row, startsAt: row.startsAt.toISOString() }));
}

export async function getEvent(id: string): Promise<EventInfo | null> {
  if (!validId(id)) return null;
  const {
    rows: [row],
  } = await database().query<DatabaseRow<EventInfo>>(
    `
 SELECT ${columns},e.description,e.duration::float8 AS duration,e.images,
        to_jsonb(e)->>'organizer' AS organizer,
        to_jsonb(e)->'agenda' AS agenda,
        (SELECT count(*)::int FROM "Registration" WHERE "eventId"=e.id AND status='WAITLISTED') AS waiting
 FROM "Event" e WHERE e.id=$1`,
    [id],
  );
  if (!row) return null;
  return {
    ...row,
    startsAt: row.startsAt.toISOString(),
    agenda: Array.isArray(row.agenda)
      ? row.agenda.filter((x) => typeof x === "string")
      : [],
  };
}
