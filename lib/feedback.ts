import { Problem } from "./api";
import { database } from "./rospin-db";

// Feedback opens 30 minutes before the scheduled end (never before the start)
// and stays open for 14 days after the end. Only people who checked in can answer.
const feedbackOpen = `
  now() >= greatest(e.starts_at, e.starts_at + e.duration * interval '1 hour' - interval '30 minutes')
  AND now() < e.starts_at + e.duration * interval '1 hour' + interval '14 days'`;

export type PendingFeedback = { eventId: number; title: string };
export type FeedbackState = {
  open: boolean;
  rating: number | null;
  comment: string;
};

// The most recent attended event this person hasn't answered or dismissed yet.
export async function pendingFeedback(userId: string): Promise<PendingFeedback | null> {
  const { rows } = await database().query<PendingFeedback>(`
    SELECT e.id AS "eventId", e.title
    FROM "CheckIn" c JOIN "ActiveEvent" e ON e.id = c."eventId"
    WHERE c."userId" = $1 AND ${feedbackOpen}
      AND NOT EXISTS (SELECT 1 FROM "EventFeedback" f WHERE f."eventId" = e.id AND f."userId" = $1)
    ORDER BY e.starts_at DESC
    LIMIT 1`, [userId]);
  return rows[0] ?? null;
}

export async function feedbackFor(userId: string, eventId: number): Promise<FeedbackState> {
  const { rows: [row] } = await database().query<FeedbackState>(`
    SELECT (${feedbackOpen}) AS open, f.rating, COALESCE(f.comment, '') AS comment
    FROM "CheckIn" c JOIN "ActiveEvent" e ON e.id = c."eventId"
    LEFT JOIN "EventFeedback" f ON f."eventId" = e.id AND f."userId" = c."userId"
    WHERE c."userId" = $1 AND c."eventId" = $2`, [userId, eventId]);
  return row ?? { open: false, rating: null, comment: "" };
}

export function eventId(value: unknown) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Problem("invalidRequest");
  return id;
}

/** Saves an answer, or with `skip` records that the prompt was closed (never overwriting an answer). */
export async function saveFeedback(userId: string, data: Record<string, unknown>) {
  const id = eventId(data.eventId);
  const skip = data.skip === true;
  const rating = Number(data.rating);
  if (!skip && !(Number.isInteger(rating) && rating >= 1 && rating <= 5))
    throw new Problem("invalidRequest");
  const comment = typeof data.comment === "string" ? data.comment.trim().slice(0, 1000) : "";

  const { rowCount } = await database().query(`
    INSERT INTO "EventFeedback" ("eventId", "userId", rating, comment)
    SELECT e.id, c."userId", $3, NULLIF($4, '')
    FROM "CheckIn" c JOIN "ActiveEvent" e ON e.id = c."eventId"
    WHERE c."userId" = $1 AND c."eventId" = $2 AND ${feedbackOpen}
    ON CONFLICT ("eventId", "userId") DO ${skip ? "NOTHING" : `UPDATE
      SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, "updatedAt" = now()`}`,
    [userId, id, skip ? null : rating, skip ? "" : comment]);
  if (!rowCount && !skip) throw new Problem("feedbackClosed", 403);
  return { ok: true };
}
