# ROSPIN registration and check-in API

This update adds no npm dependencies to the original registration project. Keep the existing pg and qrcode packages. The app uses Node crypto for HMAC-SHA256. There is no camera or scanner UI.

Stop the development server before merging. Back up your edited event files. If you installed the earlier camera version, move the app/event/[id]/scan folder outside the project and uninstall jose and @zxing/browser if nothing else needs them.

Use the existing DATABASE_URL in .env.local. For first-time local setup run

```sh
node db/local-keys.mjs
node --env-file=.env.local db/setup.mjs --seed
npm run dev
```

The local key script preserves existing keys. Keep both keys out of Git and browser code. Use /event/1 to register. Save your private reservation key for retrieval or cancellation. The QR contains only a signed event ID, registration ID and expiration time. It expires 12 hours after the scheduled start. No email is sent.

The new "Event", "Registration" and "CheckIn" tables are independent of previous lowercase tables. No old records are imported. For a waitlist demo, run UPDATE "Event" SET capacity=1 WHERE id=1; before signing up. Register two people, cancel the first booking, then refresh the second reservation.

POST /api/events/1/checkin accepts JSON with a token field containing the decoded QR text. The Authorization header must contain Bearer followed by a space and EVENT_STAFF_KEY. A successful request records attendance. The server verifies the signature, expiration, event, registration status, staff branch and duplicate check-ins. The staff key is mapped to a seeded demo staff account. Use individual authenticated staff sessions and verified participant identities before production. A signed QR can still be shared before it is first used.
