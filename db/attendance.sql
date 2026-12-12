ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 10 CHECK (points > 0);

-- Walk-ins have an attendance record but no advance reservation.
ALTER TABLE "CheckIn" ALTER COLUMN "registrationId" DROP NOT NULL;
DO $$ BEGIN
  ALTER TABLE "CheckIn" ADD CONSTRAINT checkin_event FOREIGN KEY ("eventId") REFERENCES "Event"(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The public display code and the private login continuation are not interchangeable.
CREATE TABLE IF NOT EXISTS "AttendanceToken" (
  digest text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('display', 'claim')),
  "eventId" integer NOT NULL REFERENCES "Event"(id) ON DELETE CASCADE,
  "staffId" uuid NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "expiresAt" timestamptz NOT NULL,
  "claimedBy" uuid REFERENCES "User"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS attendance_expiry ON "AttendanceToken" ("expiresAt");
