# ROSPIN Events

ROSPIN Events helps participants find events and reserve places at ROSPIN branches. Organizers can manage events, check people in and track attendance. The interface is available in English and Romanian.

## Getting started

Install Node.js 24+ with npm and start PostgreSQL 15+.

### First run on localhost

1. Create an empty PostgreSQL database named `rospin`.
2. Copy [db/local.env.example](db/local.env.example) to `.env.local` in the project root.
3. Set `DATABASE_URL` in `.env.local` to match your PostgreSQL username, password, port and database name. Keep this file out of Git.

```dotenv
DATABASE_URL=postgresql://username:password@localhost:5432/rospin
```

From the project root, run the first line once to install dependencies, generate the local keys and set up the database with sample events and demo accounts. The second line starts the app.

```sh
npm ci && node db/local-keys.mjs && npm run db:setup -- --seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). On subsequent runs, use just `npm run dev`.

**Existing database** — When an update changes the database schema, run `npm run db:setup -- --migrate-only` before starting the app. This preserves existing demo passwords and skips the sample data.

### Local demo accounts

Use the admin account to try the **Coordinator Menu** across all branches. To test the participant experience, create an account through the app.

| Email | Role | Dev password |
| --- | --- | --- |
| `admin@rospin.local` | ADMIN, all branches | `rospin-admin-dev` |
| `staff.bucuresti@rospin.local` | STAFF_EVENIMENT, București | `rospin-staff-dev` |
| `staff.cluj@rospin.local` | STAFF_EVENIMENT, Cluj-Napoca | `rospin-staff-dev` |
| `staff.timisoara@rospin.local` | STAFF_EVENIMENT, Timișoara | `rospin-staff-dev` |
| `staff.pitesti@rospin.local` | STAFF_EVENIMENT, Pitești | `rospin-staff-dev` |
| `staff.buzau@rospin.local` | STAFF_EVENIMENT, Buzău | `rospin-staff-dev` |

These defaults are for local development only. If you set `SEED_ADMIN_PASSWORD` or `SEED_STAFF_PASSWORD` in `.env.local` before setup, use those passwords instead.

## Features

### Participants

- Search by event name or venue. Filter by branch or switch between upcoming and past events.
- View photos, the schedule, location, available places and attendance points.
- Register, cancel a reservation or join the waiting list. When a place opens up, the next person in line gets it automatically.
- Add an event to Google Calendar, Outlook or Apple Calendar.
- Open **My events** to find your tickets, reservations and attendance history.
- Check your points in your profile. Rate events you attended and add an optional comment.

### Staff

The **Staff Menu** offers two tools for events in your assigned branches.

| Feature | Description |
| --- | --- |
| Scan QR | Use the camera to scan a participant’s personal Orbit ticket. |
| Generate QR | Display a QR code that participants can scan with their phones. The code changes every 30 seconds. |

### Coordinators

Coordinators can do everything staff members can do. The **Coordinator Menu** adds two tools.

| Feature | Description |
| --- | --- |
| Export attendance | Download a CSV file containing participant details and attendance records. |
| Modify Events | Create, edit, move or remove events and manage their photo galleries. |

**Export attendance** is available for branches you coordinate. The CSV lists everyone with a confirmed reservation and anyone who checked in without one. It includes names, email addresses, attendance status and check-in times in Bucharest time. Share it only with authorized organizers.

**Modify Events** lists upcoming and past events. Select an event to edit it or choose **Add event** to start with a blank form. You can change the branch, location, date, time, duration, capacity, points, organizer, description and agenda. The first photo is the cover.

Coordinators can create or transfer events to any branch. They can manage events in their own branches and events they created or transferred. Moving an event does not grant export access to the destination branch. Removing an event hides it and disables tickets while preserving attendance, feedback and awarded points.

## Attendance and points

**Staff check-in** — Participants open **My events**, select their event and choose **View code**. A staff member scans the animated Orbit ticket using **Scan QR**.

**Self check-in** — Participants scan the QR code displayed by the organizer with their phone’s camera. The website confirms attendance automatically for signed-in participants. Guests enter their email and sign in or create an account.

Both methods award points and move the event to **My events → Past events**. Each participant earns points only once per event.

## Testing the camera and QR codes

The built-in scanner needs camera permission and a secure connection. Camera access works on `http://localhost:3000` on the computer running the app. When you open the app on another device using the computer’s IP address, use HTTPS for the scanner.

To switch to HTTPS, stop the HTTP server and run the following command.

```sh
npm run dev -- --experimental-https
```

Open [https://localhost:3000](https://localhost:3000) and allow camera access. Next.js may ask for permission to create a local development certificate.

### Testing with a phone

Connect both devices to the same Wi-Fi network. Replace `192.168.1.10` below with the computer’s local IP address.

- **To scan a projected QR code with the phone’s camera**, set `QR_PUBLIC_ORIGIN` in `.env.local` to the address the phone can reach, including the protocol and port. Restart the server after changing it. For the default HTTP server, use `QR_PUBLIC_ORIGIN=http://192.168.1.10:3000`.
- **To use the staff scanner on the phone**, start the server with `npx next dev --experimental-https --hostname 192.168.1.10` and open `https://192.168.1.10:3000` on the phone. The certificate must cover that IP address and the phone must trust its issuer. If you also generate QR codes, use the same HTTPS address for `QR_PUBLIC_ORIGIN`.

## Technology stack

| Technology | Purpose |
| --- | --- |
| Next.js | Application routing and API |
| React | User interface |
| TypeScript | Application logic |
| PostgreSQL | Data storage |
| next-intl | English and Romanian translations |
| qrcode | QR code generation |
| Sharp | Image processing |
| Lucide React | Interface icons |

See [EVENTS.md](EVENTS.md) for registration, tickets and check-in API details.
