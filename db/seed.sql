-- Local demo data only. Do not grant roles to pre-existing accounts.
WITH demo AS (
  SELECT value AS role, lower(value::text) || '@example.com' AS email,
    CASE WHEN value IN ('COORDONATOR_FILIALA','STAFF_EVENIMENT','VOLUNTAR')
      THEN 'CLUJ_NAPOCA'::"Branch" END AS branch
  FROM unnest(enum_range(NULL::"Role")) AS value
), inserted AS (
  INSERT INTO "User" (email, name, branch)
  SELECT email, 'Demo ' || replace(role::text, '_', ' '), branch FROM demo
  ON CONFLICT (email) DO NOTHING RETURNING id,email
)
INSERT INTO "UserRole" ("userId", role, branch)
SELECT inserted.id, demo.role, demo.branch FROM inserted JOIN demo USING(email);

WITH minors AS (
  INSERT INTO "User" (email, name, "birthDate", branch)
  SELECT 'minor' || years || '@example.com', 'Demo ' || years,
    (timezone('Europe/Bucharest', now())::date - make_interval(years => years))::date,
    'BUCURESTI'::"Branch"
  FROM (VALUES (15),(17)) AS ages(years)
  ON CONFLICT (email) DO NOTHING RETURNING id
)
INSERT INTO "UserRole" ("userId",role) SELECT id,'PARTICIPANT' FROM minors;

-- Local scanner identity for the Bucharest workshop. Never grant roles by email.
WITH staff AS (
  INSERT INTO "User" (email,name,branch) VALUES ('scanner.bucuresti@example.com','Demo scanner','BUCURESTI')
  ON CONFLICT (email) DO NOTHING RETURNING id
)
INSERT INTO "UserRole" ("userId",role,branch) SELECT id,'STAFF_EVENIMENT','BUCURESTI' FROM staff;

-- Demo gallery: the first demo event gets the other two photos.
UPDATE "Event" SET images = ARRAY['/images/photo2.jpg','/images/photo3.jpg']
WHERE thumbnail = '/images/photo1.jpg' AND images = '{}';

-- Two more demo events, added once each (matched by title): one upcoming in
-- Cluj-Napoca with a photo gallery, and one past event in Timișoara.
INSERT INTO "Event" (title, description, starts_at, venue, thumbnail, branch, capacity, points, duration, images)
SELECT v.title, v.description, v.starts_at::timestamptz, v.venue, v.thumbnail, v.branch::"Branch",
       v.capacity, v.points, v.duration, v.images
FROM (VALUES
  ('Rocket Propulsion Workshop',
   'Build and test a small water rocket, then learn how real engines turn fuel into thrust.',
   '2027-05-22 10:00 Europe/Bucharest', 'Cluj-Napoca · Universitatea Tehnică, Sala 204',
   '/images/photo2.jpg', 'CLUJ_NAPOCA', 25, 15, 3.0, ARRAY['/images/photo3.jpg','/images/photo1.jpg']),
  ('Night Sky Observation',
   'An evening at the telescope: planets, star clusters and how to find your way around the sky.',
   '2026-10-10 20:00 Europe/Bucharest', 'Timișoara · Observatorul Astronomic',
   '/images/photo3.jpg', 'TIMISOARA', 40, 10, 2.0, ARRAY[]::text[])
) AS v(title, description, starts_at, venue, thumbnail, branch, capacity, points, duration, images)
WHERE NOT EXISTS (SELECT 1 FROM "Event" e WHERE e.title = v.title);
