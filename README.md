# ROSPIN events

Use Node.js 24+, npm and PostgreSQL 15+. Create a local database, copy
`db/local.env.example` to `.env.local` and set `DATABASE_URL` to its connection URL.
Keep this file out of Git.

```sh
npm ci
node db/local-keys.mjs
node --env-file=.env.local db/setup.mjs
npm run dev
```

Open [the event list](http://localhost:3000). On a new demo installation, add
`--seed` to the setup command for sample roles. See [EVENTS.md](EVENTS.md) for
registration, personal tickets and the staff API.

For an existing database use `npm run db:setup -- --migrate-only` to update
the schema without refreshing demo staff credentials.

## Event menus

Staff, branch coordinators and admins can scan QR codes, generate codes and
export attendance for authorized events. Open the staff or coordinator menu,
choose **Export attendance (CSV)**, select an event and click **Download CSV**.
Opening the menu on an event page preselects that event.

The CSV uses the interface language, UTF-8 and Bucharest time. It includes
registered participants and everyone checked in, including walk-ins. Cancelled
and waitlisted reservations without a check-in are excluded. The file contains
names and email addresses, so share it only with authorized organizers.

### Editing events

**Coordinator Menu → Modify Events** opens `/staff/manage` in a new tab.
All active events are listed. Coordinators can create or transfer events to any branch.
They can manage events in their branches and those they created or transferred. A role without a branch gives access to all branches.
Dates and times use Bucharest time. The first photo is the cover. Upload up
to 10 JPEG, PNG or WebP images (20 MB total per save). Uploaded images are
resized and stored as WebP in PostgreSQL.

Removing an event hides it and disables tickets while retaining the attendance,
feedback and points history. Increasing capacity promotes waiting participants
in order. Saving an outdated version returns a conflict.

## Staff scanning

1. Open an event as a participant. Select **Join** to sign up or log in, then
   open **View Orbit code**. Existing registrations work without signing up again.
2. On another device or in a separate browser profile, sign in as staff for
   that branch and choose **Scan QR** from the event page.
   On the home page the scanner detects the event from the ticket.
3. Allow camera access and hold the Orbit pattern steady in the scan window.
   The participant's ticket displays a confirmation. Repeated scans, including
   through the other check-in method, give no extra points.

Use localhost or HTTPS for the scanner. Plain HTTP over a LAN can display
tickets and the projected QR, but the browser will block camera access.

## Online self check-in

1. Sign in with an account that has the `STAFF_EVENIMENT`, `COORDONATOR_FILIALA` or `ADMIN` role for
   the event branch. A role with no branch applies to all branches.
2. Open the event and choose **Generate QR**. From the home page,
   pick an event if several are available. Keep the new tab visible. The standard QR is stationary and refreshes every 30 seconds.
3. Scan the displayed QR with the phone's camera. The website confirms attendance
   for the signed-in user. Guests enter their email, then log in or create an account.
4. Check **My events → Past events** and the profile balance. Scanning again
   should show that attendance was already recorded and leave the balance unchanged.

The QR uses the generator's origin by default. For a phone on the same local
network, set `QR_PUBLIC_ORIGIN` to the computer's reachable origin including
the port, then restart the dev server. Update it if the address changes.
Sign in on the same origin that the phone will open. Use test accounts on local
HTTP and HTTPS for deployed sites.

## Checks

```sh
npm run typecheck
npm run build
node --env-file=.env.local --test tests/*.test.mjs
```

The integration test runs the production build on a temporary loopback port.
It creates and removes a separate PostgreSQL schema, so the local database
user needs permission to create schemas. It covers staff scope, code expiry,
walk-ins, duplicate scans, concurrent requests, points, attendance history,
feedback, coordinator access, photo uploads and the event lifecycle.
