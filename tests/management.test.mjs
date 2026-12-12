import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { testApp } from "./test-app.mjs";

function draft(overrides = {}, photos = []) {
  const data = new FormData();
  const values = {
    title: "Test", venue: "Lab", branch: "BUCURESTI", start: "2030-07-12T10:30",
    description: "Testing", organizer: "ROSPIN", agenda: "Welcome\nTalk",
    capacity: 1, duration: 1.5, points: 15, revision: 1, ...overrides,
  };
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  for (const image of photos) data.append("photos", image);
  return data;
}

test("Coordinator lifecycle, permissions, gallery and reservations", async t => {
  const { db, origin, api, account } = await testApp(t);
  const coordinator = await account("coordinator");
  const staff = await account("staff");
  const guest = await account("guest");
  await db.query(`INSERT INTO "UserRole" ("userId",role,branch)
    SELECT id,'COORDONATOR_FILIALA','BUCURESTI' FROM "User" WHERE name='coordinator';
    INSERT INTO "UserRole" ("userId",role,branch)
    SELECT id,'STAFF_EVENIMENT','BUCURESTI' FROM "User" WHERE name='staff'`);
  const path = "manage/events";
  await api(path, null, undefined, 401);
  await api(path, guest, draft(), 403);
  await api(path, staff, draft(), 403);
  const created = await api(path, coordinator, draft({ branch: "PITESTI" }), 201);
  const moved = path + "?id=" + created.id;
  for (const [index, branch] of ["TIMISOARA", "BUZAU", "CLUJ_NAPOCA", "BUCURESTI"].entries()) {
    await api(moved, coordinator, draft({ branch, revision: index + 1 }), 200, "PUT");
    const result = await api(moved, coordinator);
    assert.equal(result.event.branch, branch);
    assert.equal(result.readOnly, false);
  }
  await api(path, coordinator, draft({ branch: "ALL" }), 403);
  await api(path, coordinator, draft({ start: "21111-07-12T10:30" }), 400);
  await api(path, coordinator, draft({ start: "2030-03-31T03:30" }), 400);
  await api(path, coordinator, draft({ points: -1 }), 400);
  await api(path, coordinator, draft({}, ["/images/photo1.jpg"]), 400);
  assert.deepEqual(await api(path + "?scope", coordinator), { scope: ["BUCURESTI"] });
  await db.query(`UPDATE "Event" SET branch='PITESTI' WHERE id=1`);
  await api(path + "?id=1", coordinator, draft(), 403, "PUT");
  await api(path + "?id=1", coordinator, { revision: 1 }, 403, "DELETE");
  await api(path, coordinator, draft({}, [new Blob(["broken"], { type: "image/png" })]), 400);
  const photo = async n => new Blob([await readFile("public/images/photo" + n + ".jpg")], { type: "image/jpeg" });
  const { id } = await api(path, coordinator, draft({}, [await photo(1), await photo(2)]), 201);
  const edit = path + "?id=" + id;
  const read = async () => (await api(edit, coordinator)).event;
  const event = await read();
  assert.equal(event.startsAt, "2030-07-12T07:30:00.000Z");
  assert.deepEqual(event.agenda, ["Welcome", "Talk"]);
  assert.equal(event.images.length, 1);
  assert.equal((await fetch(origin + event.thumbnail)).headers.get("content-type"), "image/webp");
  await api(edit, coordinator, draft({ branch: "ALL" }), 403, "PUT");
  await api(edit, staff, { revision: 1 }, 403, "DELETE");
  const register = "events/" + id + "/registrations";
  await api(register, guest, {}, 201);
  const second = await account("waiting");
  assert.equal((await api(register, second, {}, 201)).status, "WAITLISTED");
  await api(edit, coordinator, draft({ title: "Updated", capacity: 2 }, event.images), 200, "PUT");
  assert.equal((await read()).title, "Updated");
  assert.equal((await read()).thumbnail, event.images[0]);
  assert.equal((await fetch(origin + event.thumbnail)).status, 404);
  assert.equal((await api(register, second)).status, "REGISTERED");
  await api(edit, coordinator, draft({ revision: 2 }), 409, "PUT");
  await api(edit, coordinator, draft(), 409, "PUT");
  await api(edit, coordinator, { revision: 1 }, 409, "DELETE");
  await api(edit, coordinator, { revision: 2 }, 200, "DELETE");
  await api(edit, coordinator, undefined, 404);
  await api(register, guest, {}, 404);
  assert.ok(!(await api("staff/events", staff)).some(event => event.id === id));
  assert.ok(!(await api("account?events", guest)).some(event => event.id === id));
  assert.equal((await db.query('SELECT id FROM "Registration" WHERE "eventId"=$1', [id])).rowCount, 2);
  assert.equal((await db.query(`SELECT id FROM "AuditLog" WHERE entity='Event' AND "entityId"=$1`, [id])).rowCount, 3);
});
