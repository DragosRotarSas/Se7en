import { accountStep, currentUser, endSession, identify, startSession } from "../../../lib/accounts";
import { errorResponse, json, readBody } from "../../../lib/api";
import { transaction } from "../../../lib/rospin-db";
import { listEvents } from "../../events";

export async function GET(request: Request) {
  try {
    const user = await currentUser(request);
    if (new URL(request.url).searchParams.has("events")) {
      return json(await listEvents(user.id));
    }
    return json(user);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const data = await readBody(request);
    const mode = data.mode;
    if (mode === "email") return json({ next: await accountStep(data.email) });
    if (mode === "logout") {
      await endSession(request);
      return json({ ok: true });
    }
    const sessionToken = await transaction(async db => {
      const user = await identify(db, data, mode);
      return startSession(db, user.id);
    });
    return json({ sessionToken });
  } catch (error) {
    return errorResponse(error);
  }
}
