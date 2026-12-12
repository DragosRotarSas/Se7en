# ROSPIN registration and check-in API

This update adds no npm dependencies to the original registration project. Keep the existing pg and qrcode packages. The app uses Node crypto for HMAC-SHA256. There is no camera or scanner UI.

Stop the development server before merging. Back up your edited event files. If you installed the earlier camera version, move the app/event/[id]/scan folder outside the project and uninstall jose and @zxing/browser if nothing else needs them.

Use the existing DATABASE_URL in .env.local. For first-time local setup run

```sh
node db/local-keys.mjs
node --env-file=.env.local db/setup.mjs --seed
npm run dev
```

The local key script preserves existing keys. Keep both keys out of Git and browser code. Use /event/1 to register. Sign in to retrieve or cancel a reservation from My events. For an existing installation, run `node --env-file=.env.local db/setup.mjs` without the seed flag to apply the account migration.

The account dialog and event form first submit the email to POST /api/account with mode `email`. The response selects `login` or `signup`. Only the final submission creates a session. Guests submit the selected mode and credentials to the registration endpoint. New participants choose a password of at least eight characters. Account creation and registration commit together. There is no email delivery or password recovery in this demo. Returning guests must enter their password. Signed-in participants register with their account details. Sessions expire after seven days. The profile sums PointTransaction records. My events includes active reservations and waitlist entries, grouped by the event start time.

Legacy contacts and seeded users without password hashes cannot sign in until a trusted administrator provisions credentials. Existing users must sign in again after the switch to bearer tokens. Keep the existing UserRole assignments for ADMIN, COORDONATOR_FILIALA and STAFF_EVENIMENT. Public signup cannot assign these roles.

Login, signup and first-time guest registration return `sessionToken`. The client stores only this token in localStorage and sends it as `Authorization: Bearer <token>` on account and reservation requests. PostgreSQL stores its SHA-256 digest. Logout revokes it and clears browser storage for this session. No application cookies are used. Scripts on this origin can read localStorage, so protect against XSS and use HTTPS outside localhost.

GET /api/account returns the current profile. GET /api/account?events returns the current user's events. GET /api/events/1/registrations returns the user's ticket or null. API errors use a stable code such as `{"error":"invalidCredentials"}`. Add translations under `errors` in both message files.

The QR contains only a signed event ID, registration ID and expiration time. It expires 12 hours after the scheduled start. No email is sent.

The new "Event", "Registration" and "CheckIn" tables are independent of previous lowercase tables. No old records are imported. For a waitlist demo, run UPDATE "Event" SET capacity=1 WHERE id=1; before signing up. Register two people, cancel the first booking, then refresh the second reservation.

POST /api/events/1/checkin accepts JSON with a token field containing the decoded QR text. The Authorization header must contain Bearer followed by a space and EVENT_STAFF_KEY. A successful request records attendance. The server verifies the signature, expiration, event, registration status, staff branch and duplicate check-ins. The staff key is mapped to a seeded demo staff account. Use individual authenticated staff sessions and verified participant identities before production. A signed QR can still be shared before it is first used.
