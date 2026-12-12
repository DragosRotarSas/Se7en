-- Legacy contacts and seeded staff cannot log in until provisioned.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordHash" text;

CREATE TABLE IF NOT EXISTS "Session" (
  "tokenHash" text PRIMARY KEY,
  "userId" uuid NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "expiresAt" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON "Session" ("expiresAt");

-- Account ownership replaces the per-browser management key for new tickets.
ALTER TABLE "Registration" ALTER COLUMN "managementHash" DROP NOT NULL;
