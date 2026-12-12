import { readFile, appendFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
const file = ".env.local";
const env = await readFile(file, "utf8");
for (const name of ["EVENT_SIGNING_KEY", "EVENT_STAFF_KEY"]) {
  if (!new RegExp("^\\s*" + name + "\\s*=", "m").test(env)) {
    await appendFile(file, "\n" + name + "=" + randomBytes(32).toString("hex") + "\n");
  }
}
console.log("Keys in .env.local. Keep both keys private.");
