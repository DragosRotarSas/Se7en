import { currentCoordinator } from "../../../../../lib/accounts";
import { errorResponse, Problem } from "../../../../../lib/api";
import { validId } from "../../../../../lib/events";
import { transaction } from "../../../../../lib/rospin-db";
import { coordinatorRoles, requireStaffEvent } from "../../../../../lib/staff";
import en from "../../../../../messages/en.json";
import ro from "../../../../../messages/ro.json";

type Entry = { name: string; email: string; checkedAt: string | null };

function csvRow(values: string[]) {
  return values.map(value => {
    // Prevent spreadsheet apps from evaluating participant input as a formula.
    const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",");
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentCoordinator(request);
    const { id } = await context.params;
    if (!validId(id)) throw new Problem("invalidRequest");
    const { title, rows } = await transaction(async db => {
      const event = await requireStaffEvent(db, user.id, Number(id), { roles: coordinatorRoles });
      // UNION includes walk-ins and counts a checked-in registrant only once.
      const { rows } = await db.query<Entry>(`
        WITH roster AS (
          SELECT "userId" FROM "Registration" WHERE "eventId"=$1 AND status='REGISTERED'
          UNION
          SELECT "userId" FROM "CheckIn" WHERE "eventId"=$1
        )
        SELECT u.name, u.email,
          to_char(c."createdAt" AT TIME ZONE 'Europe/Bucharest', 'YYYY-MM-DD HH24:MI:SS') AS "checkedAt"
        FROM roster r JOIN "User" u ON u.id=r."userId"
        LEFT JOIN "CheckIn" c ON c."eventId"=$1 AND c."userId"=r."userId"
        ORDER BY u.name, u.email`, [event.id]);
      return { title: event.title, rows };
    });

    const m = new URL(request.url).searchParams.get("lang") === "en" ? en : ro;
    const csv = [
      csvRow([m.csv.event, m.fullName, m.email, m.csv.attendance, m.csv.checkedAt]),
      ...rows.map(row => csvRow([title, row.name, row.email,
        row.checkedAt ? m.csv.present : m.csv.absent, row.checkedAt ?? ""])),
    ];
    return new Response("\uFEFF" + csv.join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rospin-${id}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
