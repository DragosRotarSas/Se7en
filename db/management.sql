-- Keep registrations, check-ins, feedback and earned points when retiring an event.
ALTER TABLE "Event"
  ADD COLUMN IF NOT EXISTS organizer text,
  ADD COLUMN IF NOT EXISTS agenda text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE OR REPLACE VIEW "ActiveEvent" AS
  SELECT * FROM "Event" WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS "EventPhoto" (
  id uuid PRIMARY KEY,
  "eventId" integer NOT NULL REFERENCES "Event"(id) ON DELETE CASCADE,
  image bytea NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_by_event ON "EventPhoto" ("eventId");
