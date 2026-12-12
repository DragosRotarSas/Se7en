import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import next from "next";
import pg from "pg";

// Use the built API against an empty, private schema. Never seed the application's tables.
test("QR attendance, staff scope and points", async t => {
  const url = new URL(process.env.DATABASE_URL);
  const schema = "qr_test_" + randomBytes(10).toString("hex");
  const db = new pg.Client({ connectionString: url.href });
  await db.connect();
  await db.query("CREATE SCHEMA " + schema);
  t.after(async () => {
    await db.query("DROP SCHEMA " + schema + " CASCADE");
    await db.end();
  });
  await db.query("SET search_path TO " + schema);
  url.searchParams.set("options", "-c search_path=" + schema);
  process.env.DATABASE_URL = url.href;
  process.env.QR_PUBLIC_ORIGIN = "";
  await import("../db/setup.mjs");

  const app = next({ dev: false });
  await app.prepare();
  const server = createServer(app.getRequestHandler());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await app.close();
    await globalThis.eventsPool?.end();
  });
  const origin = "http://127.0.0.1:" + server.address().port;

  async function api(path, session, body, expected = 200, method = body ? "POST" : "GET") {
    const headers = { "Content-Type": "application/json" };
    if (session) headers.Authorization = "Bearer " + session;
    const response = await fetch(origin + "/api/" + path, { method, headers, body: JSON.stringify(body) });
    const data = await response.json();
    assert.equal(response.status, expected, path + " " + (data?.error || ""));
    return data;
  }
  async function account(name) {
    const data = await api("account", null, {
      mode: "signup", name, email: name + "@example.invalid", password: randomBytes(16).toString("hex"),
    });
    return data.sessionToken;
  }
  const staff = await account("staff");
  const coordinator = await account("coordinator");
  const participant = await account("participant");
  await db.query(`INSERT INTO "UserRole" ("userId",role,branch)
    SELECT id,'STAFF_EVENIMENT','BUCURESTI' FROM "User" WHERE name='staff'`);
  await db.query(`INSERT INTO "UserRole" ("userId",role,branch)
    SELECT id,'COORDONATOR_FILIALA','BUCURESTI' FROM "User" WHERE name='coordinator'`);
  await db.query(`UPDATE "Event" SET points=17, starts_at=now()+interval '1 day';
    INSERT INTO "Event" (title,description,starts_at,venue,thumbnail,branch)
    VALUES ('Other','Test',now(),'Test','','PITESTI')`);
  for (const [session, staffAccess, coordinatorAccess] of [
    [participant, false, false], [staff, true, false], [coordinator, true, true],
  ]) {
    const profile = await api("account", session);
    assert.equal(profile.isStaff, staffAccess);
    assert.equal(profile.isCoordinator, coordinatorAccess);
  }
  assert.deepEqual((await api("staff/qr", coordinator)).map(e => e.id), [1]);
  await api("staff/qr", coordinator, { eventId: 1 });
  await api("staff/qr", coordinator, { eventId: 2 }, 403);
  assert.deepEqual((await api("staff/qr", staff)).map(e => e.id), [1]);
  await api("staff/qr", participant, { eventId: 1 }, 403);
  await api("staff/qr", staff, { eventId: 2 }, 403);
  const existing = await api("events/1/registrations", participant, {}, 201);
  assert.match(existing.orbit, /^[A-Za-z0-9_-]{43}$/);
  assert.equal((await api("account?events", participant))[0].attended, false);

  const { token, seconds } = await api("staff/qr", staff, { eventId: 1 });
  assert.equal(seconds, 30);
  const scan = () => api("attendance", null, { code: token });
  const redeem = (session, claim, status = 200) =>
    api("attendance", session, { claim }, status, "PATCH");
  const [first, second, guest] = await Promise.all([scan(), scan(), scan()]);
  await redeem(null, first.claim, 401);
  await redeem(participant, token, 410);
  await db.query(`UPDATE "AttendanceToken" SET "expiresAt"=now() WHERE kind='display'`);
  await api("attendance", null, { code: token }, 410);
  const results = await Promise.all([redeem(participant, first.claim), redeem(participant, second.claim)]);
  assert.deepEqual(results.map(r => r.points).sort((a, b) => a - b), [0, 17]);
  assert.equal((await api("account", participant)).points, 17);
  assert.equal((await api("events/1/registrations", participant)).status, "CHECKED_IN");
  const walkIn = await account("walkin");
  await redeem(walkIn, first.claim, 410);
  assert.equal((await redeem(walkIn, guest.claim)).points, 17);
  for (const session of [participant, walkIn]) {
    const events = await api("account?events", session);
    assert.equal(events.length, 1);
    assert.equal(events[0].attended, true);
  }
  assert.equal((await db.query('SELECT * FROM "CheckIn"')).rowCount, 2);
  assert.equal((await db.query('SELECT * FROM "PointTransaction"')).rowCount, 2);
  assert.equal((await db.query(`SELECT * FROM "AuditLog" WHERE action='event.checkin'`)).rowCount, 2);

  // The Orbit scanner shares the attendance record with the projected QR.
  const scanTicket = (session, token, status, eventId) =>
    api("staff/scan", session, { token, eventId }, status);
  assert.equal((await scanTicket(staff, existing.orbit, 409)).error, "checkedIn");
  assert.equal((await scanTicket(coordinator, existing.orbit, 409)).error, "checkedIn");
  const guestTicket = await api("events/1/registrations", null, {
    mode: "signup", name: "Guest", email: "guest@example.invalid", password: randomBytes(16).toString("hex"),
  }, 201);
  const { sessionToken: member, orbit } = guestTicket;

  // One confirmed attendee, one walk-in and one absent registrant.
  assert.deepEqual((await api("staff/events", staff)).map(e => e.id), [1]);
  const roster = "events/1/attendance";
  await api(roster, null, undefined, 401);
  await api(roster, participant, undefined, 403);
  await api("events/2/attendance", staff, undefined, 403);
  await api("events/2/attendance", coordinator, undefined, 403);
  async function exportCsv(session, lang) {
    const response = await fetch(origin + "/api/" + roster + "?lang=" + lang, {
      headers: { Authorization: "Bearer " + session },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/csv/);
    assert.match(response.headers.get("content-disposition"), /attachment/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return response.text();
  }
  const csv = await exportCsv(staff, "ro");
  assert.ok(csv.includes('"Prezență"'));
  assert.equal(csv.trimEnd().split("\r\n").length, 4);
  assert.match(csv, /"participant@example.invalid","Prezent","\d{4}-/);
  assert.match(csv, /"walkin@example.invalid","Prezent","\d{4}-/);
  assert.match(csv, /"guest@example.invalid","Absent",""/);
  assert.match(await exportCsv(coordinator, "en"), /"guest@example.invalid","Absent",""/);
  assert.equal((await api("events/1/registrations", member)).orbit, orbit);
  await scanTicket(null, orbit, 401);
  await scanTicket(participant, orbit, 403);
  await scanTicket(staff, orbit, 400, 2);
  await scanTicket(staff, token, 400);
  await db.query(`UPDATE "Event" SET branch='PITESTI' WHERE id=1`);
  await scanTicket(staff, orbit, 403);
  await db.query(`UPDATE "Event" SET branch='BUCURESTI' WHERE id=1`);
  const display = await api("staff/qr", staff, { eventId: 1 });
  const pending = await api("attendance", null, { code: display.token });
  assert.equal((await scanTicket(staff, orbit, 200, "1")).status, "CHECKED_IN");
  assert.equal((await scanTicket(staff, orbit, 409)).error, "checkedIn");
  assert.equal((await redeem(member, pending.claim)).points, 0);
  assert.equal((await api("account", member)).points, 17);
  assert.equal((await api("account?events", member))[0].attended, true);
  assert.equal((await api("events/1/registrations", member)).status, "CHECKED_IN");
  const operator = await api("account", staff);
  const attendance = await db.query('SELECT "staffId" FROM "CheckIn" WHERE "registrationId" IS NOT NULL');
  assert.ok(attendance.rows.every(row => row.staffId === operator.id));

  const cancelled = await account("cancelled");
  const pass = await api("events/1/registrations", cancelled, {}, 201);
  await api("events/1/registrations", cancelled, {}, 200, "DELETE");
  await scanTicket(staff, pass.orbit, 409);
  assert.equal((await api("account", cancelled)).points, 0);
  await db.query('UPDATE "User" SET name=$1 WHERE email=$2', ['=André, "Test"', "guest@example.invalid"]);
  const finalCsv = await exportCsv(coordinator, "en");
  assert.doesNotMatch(finalCsv, /cancelled@example.invalid/);
  assert.ok(finalCsv.includes(`"'=André, ""Test""","guest@example.invalid","Present"`));
  assert.equal((await db.query('SELECT * FROM "CheckIn"')).rowCount, 3);
  assert.equal((await db.query('SELECT * FROM "PointTransaction"')).rowCount, 3);
});
