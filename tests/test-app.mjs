import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import next from "next";
import pg from "pg";

// Use the built API against an empty, private schema. Never seed the application's tables.
export async function testApp(t) {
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
    const headers = body instanceof FormData ? {} : { "Content-Type": "application/json" };
    if (session) headers.Authorization = "Bearer " + session;
    const response = await fetch(origin + "/api/" + path, { method, headers, body: body instanceof FormData ? body : JSON.stringify(body) });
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
  return { db, origin, api, account };
}
