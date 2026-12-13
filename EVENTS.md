# ROSPIN registration and check-in API

Personal Orbit tickets and the staff scanner share the layout in `app/orbitCode.ts`.
The projected QR is a separate, standard image generated with the existing
`qrcode` package. Both paths use `recordAttendance` for check-in and points.

See [Getting started](README.md#getting-started) for local setup, demo accounts and database updates.
For camera access on a phone, see [Testing the camera and QR codes](README.md#testing-the-camera-and-qr-codes).

Guests select **Participă** or **Join** to reveal the event form. Editing the email restarts the email step. The account dialog and event form first submit the email to POST /api/account with mode `email`. The response selects `login` or `signup`. Only the final submission creates a session. Guests submit the selected mode and credentials to the registration endpoint. New participants choose a password of at least eight characters. Account creation and registration commit together. There is no email delivery or password recovery in this demo. Returning guests must enter their password. Signed-in participants register with their account details. Sessions expire after seven days. The profile sums PointTransaction records. My events includes active reservations, waitlist entries and checked-in events. Attendance takes precedence over the start time when grouping events.

Legacy contacts and seeded users without password hashes cannot sign in until a trusted administrator provisions credentials. Existing users must sign in again after the switch to bearer tokens. Keep the existing UserRole assignments for ADMIN, COORDONATOR_FILIALA and STAFF_EVENIMENT. Public signup cannot assign these roles.

Login, signup and first-time guest registration return `sessionToken`. The client stores only this token in localStorage and sends it as `Authorization: Bearer <token>` on account and reservation requests. PostgreSQL stores its SHA-256 digest. Logout revokes it and clears browser storage for this session. No application cookies are used. Scripts on this origin can read localStorage, so protect against XSS and use HTTPS outside localhost.

GET /api/account returns the current profile. GET /api/account?events returns the current user's events. GET /api/events/1/registrations returns the user's ticket or null. API errors use a stable code such as `{"error":"invalidCredentials"}`. Add translations under `errors` in both message files.

## Orbit tickets and staff scanning

Confirmed registrations return an `orbit` value. The animated pattern encodes
the registration UUID and a 128-bit HMAC tag bound to the event and expiry.
It expires 48 hours after the scheduled end. Waitlisted participants receive
no ticket until promoted. While open, the ticket checks registration status
every five seconds and animates a confirmation on `CHECKED_IN`.

**Staff Menu → Scan QR** opens `/staff/scan` in a new tab. Camera access needs
localhost or HTTPS. The page uses the logged-in staff session. POST
`/api/staff/scan` accepts `token` and an optional `eventId`. Opening from an event
page restricts scans to that event. Otherwise the server looks up the event from
the registration. The server verifies the staff role and branch, signature,
expiry and active registration. A repeated scan returns HTTP 409 with `checkedIn`.
After a successful scan the staff member's ID is saved with the attendance.

The new "Event", "Registration" and "CheckIn" tables are independent of previous lowercase tables. No old records are imported. For a waitlist demo, run UPDATE "Event" SET capacity=1 WHERE id=1; before signing up. Register two people, cancel the first booking, then refresh the second reservation.

The older `POST /api/events/1/checkin` endpoint still accepts previously issued
signed ticket strings with `EVENT_STAFF_KEY` as a bearer token. It uses the
configured demo staff account. The browser scanner never receives this key.

## Rotating QR for participant self check-in

Each event has a positive `points` value, initially 10. Walk-ins have a CheckIn with no registration ID.
Attendance does not create a reservation or change seat counts. A participant
with a CheckIn sees that event under Past events even before its scheduled start.

- GET /api/staff/qr lists eligible events. POST with `{ "eventId": 1 }` issues a
  random display token valid for 30 seconds. Only the digest is stored. The QR
  encodes a web URL with the token in the fragment.
- POST /api/attendance exchanges a valid `code` for a private `claim` valid for
  ten minutes. Keep the tab open while logging in. PATCH with that claim and
  the participant session confirms attendance. Staff scope is checked again.
- Both check-in methods use the same transaction for attendance, point credit
  and audit. The unique event/user pair and the point key prevent double credit.
  Expired tokens are rejected immediately and pruned on the next QR generation.

Staff can display a code regardless of the scheduled start time. A live code
can be shared during its validity window. This flow requires connectivity.

## Attendance export

Only coordinators and admins can export attendance. The server checks the coordinator
role for the event’s branch on both requests. A staff role in another branch grants
access to QR tools there only.

- `GET /api/staff/events?for=export` lists events available for export.
- `GET /api/events/1/attendance?lang=en` downloads the event’s CSV in English. Use
  `lang=ro` for Romanian. A signed-in user without the required role receives HTTP 403.

See [Coordinators](README.md#coordinators) for the export contents and event editor.
