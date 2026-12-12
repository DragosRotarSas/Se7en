DO $$ BEGIN
  CREATE TYPE "Branch" AS ENUM ('BUCURESTI','CLUJ_NAPOCA','TIMISOARA','PITESTI','BUZAU');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "Role" AS ENUM (
    'ADMIN','COORDONATOR_FILIALA','RESPONSABIL_VOLUNTARI','FINANCIAR',
    'EDITOR_CURS','EDITOR_STIRI','STAFF_EVENIMENT','VOLUNTAR','PARTICIPANT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "User" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND email <> ''),
  name text NOT NULL CHECK (btrim(name) <> ''),
  "birthDate" date,
  branch "Branch",
  "createdAt" timestamptz NOT NULL DEFAULT now()
);

-- User.roles is the one-to-many relationship below.
CREATE TABLE IF NOT EXISTS "UserRole" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES "User"(id),
  role "Role" NOT NULL,
  branch "Branch",
  UNIQUE NULLS NOT DISTINCT ("userId", role, branch)
);

CREATE TABLE IF NOT EXISTS "AuditLog" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "actorId" uuid REFERENCES "User"(id),
  action text NOT NULL,
  entity text NOT NULL,
  "entityId" text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_by_entity ON "AuditLog" (entity,"entityId","createdAt");

CREATE TABLE IF NOT EXISTS "PointTransaction" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES "User"(id),
  points integer NOT NULL CHECK (points <> 0),
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  source text NOT NULL CHECK (btrim(source) <> ''),
  "sourceId" text NOT NULL CHECK (btrim("sourceId") <> ''),
  "idempotencyKey" text NOT NULL UNIQUE CHECK ("idempotencyKey" ~ '^[^:]+:[^:]+:[^:]+$'),
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS points_by_user ON "PointTransaction" ("userId","createdAt");

CREATE OR REPLACE FUNCTION prevent_points_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Point transactions are immutable. Insert a compensating transaction.';
END $$;
CREATE OR REPLACE TRIGGER points_immutable
BEFORE UPDATE OR DELETE OR TRUNCATE ON "PointTransaction"
FOR EACH STATEMENT EXECUTE FUNCTION prevent_points_rewrite();
