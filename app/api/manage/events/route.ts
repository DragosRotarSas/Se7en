import { getEvent, listEvents } from "../../../events";
import { currentUser } from "../../../../lib/accounts";
import { errorResponse, json, Problem, readBody } from "../../../../lib/api";
import { canEditEvent, coordinatorScope, deleteEvent, saveEvent } from "../../../../lib/event-management";
import { maxUploadBytes } from "../../../../lib/event-options";
import { validId } from "../../../../lib/events";

async function handle(request: Request) {
  try {
    const user = await currentUser(request);
    if (!user.isCoordinator) throw new Problem("coordinatorOnly", 403);
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    if (id !== null && !validId(id)) throw new Problem("invalidRequest");
    if (request.method === "GET") {
      const scope = await coordinatorScope(user.id);
      if (params.has("scope")) return json({ scope });
      if (!id) return json({ scope, events: await listEvents() });
      const event = await getEvent(id);
      if (!event) throw new Problem("notFound", 404);
      return json({ scope, event, readOnly: !await canEditEvent(user.id, scope, event) });
    }
    if (request.method === "DELETE" && id) {
      const { revision } = await readBody(request);
      return json(await deleteEvent(user.id, Number(id), Number(revision)));
    }
    if ((request.method === "POST" && !id) || (request.method === "PUT" && id)) {
      if (Number(request.headers.get("content-length")) > maxUploadBytes + 128 * 1024)
        throw new Problem("photoLimit", 413);
      const form = await request.formData().catch(() => { throw new Problem("invalidRequest"); });
      return json(await saveEvent(user.id, id ? Number(id) : null, form), id ? 200 : 201);
    }
    throw new Problem("invalidRequest");
  } catch (error) {
    return errorResponse(error);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
