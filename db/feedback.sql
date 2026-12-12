-- What attendees thought of an event: a 1–5 rating and an optional comment.
-- A row without a rating means the person closed the prompt without answering,
-- so it isn't shown to them again (they can still rate from the event page).
CREATE TABLE IF NOT EXISTS "EventFeedback" (
  "eventId" integer NOT NULL REFERENCES "Event"(id) ON DELETE CASCADE,
  "userId" uuid NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 1000),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("eventId", "userId")
);
